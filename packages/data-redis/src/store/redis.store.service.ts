import crypto from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import {
  AppConfig,
  AppConfigDataNoSQL,
  ApplicationError,
  ConfigProviderService,
  Constants as CoreConstants,
  DataSaveOnConflict,
  GenericObject,
  LoggerService,
  NoSQLType
} from '@node-c/core';

import Redis, { ChainableCommander, Cluster } from 'ioredis';
import Valkey from 'iovalkey';

import { Constants } from '../common/definitions/common.constants.js';

import {
  AddSetCommandsOptions,
  GetOptions,
  RedisConnectionSettings,
  RedisHashFieldTTLCommand,
  RedisStoreTransaction,
  ScanOptions,
  ScanValue,
  SetOptions,
  StoreDeleteOptions
} from './redis.store.definitions.js';

const BITS_IN_A_BYTE = 8;
const CLUSTER_HASH_SLOT_COUNT = 16_384;
const CRC16_HIGH_BIT = 0x80_00;
const CRC16_MASK = 0xff_ff;
const CRC16_POLYNOMIAL = 0x10_21;
const DEFAULT_REDIS_SERVER_PORT = 6379;
const DEFAULT_SENTINEL_MASTER_NAME = 'mymaster';
const DEFAULT_SENTINEL_ROLE = 'master';
const RETRY_INTERVAL_TIMER_MS = 500;
const RETRY_INTERVAL_MS = 60_000;

@Injectable()
export class RedisStoreService {
  @Inject(ConfigProviderService)
  protected configProvider: ConfigProviderService;
  @Inject(CoreConstants.DATA_MODULE_NAME)
  protected dataModuleName: string;
  @Inject(LoggerService)
  protected logger: LoggerService;
  protected transactions: GenericObject<RedisStoreTransaction | undefined>;

  protected get clusterMode(): boolean {
    const { clusterMode } = this.configProvider.config.data[
      this.dataModuleName
    ] as AppConfigDataNoSQL;
    return Boolean(clusterMode);
  }
  protected get storeKey(): string {
    const { storeKey } = this.configProvider.config.data[
      this.dataModuleName
    ] as AppConfigDataNoSQL;
    return storeKey;
  }
  protected get useHashmap(): boolean {
    const { useHashmap } = this.configProvider.config.data[
      this.dataModuleName
    ] as AppConfigDataNoSQL;
    return typeof useHashmap === 'undefined' ? true : useHashmap;
  }

  constructor(
    @Inject(Constants.REDIS_CLIENT)
    protected client: Redis.default | Cluster
  ) {
    this.transactions = {};
  }

  protected addSetCommands(
    commander: ChainableCommander,
    options: AddSetCommandsOptions
  ): void {
    const { storeKey, useHashmap } = this;
    const { handle, keepTTL, overwrite, ttl, value } = options;
    // iovalkey has no methods for the hash field TTL commands, so they're sent with call
    if (useHashmap) {
      if (keepTTL) {
        commander.call(
          RedisHashFieldTTLCommand.HSetEx,
          storeKey,
          'KEEPTTL',
          'FIELDS',
          1,
          handle,
          value
        );
        return;
      }
      if (overwrite) {
        commander.hset(storeKey, handle, value);
      } else {
        commander.hsetnx(storeKey, handle, value);
      }
      if (ttl) {
        commander.call(
          RedisHashFieldTTLCommand.HExpire,
          storeKey,
          ttl,
          'NX',
          'FIELDS',
          1,
          handle
        );
      }
      return;
    }
    const key = this.getFullKey(handle);
    if (keepTTL) {
      commander.set(key, value, 'KEEPTTL');
      return;
    }
    if (overwrite) {
      commander.set(key, value);
    } else {
      commander.set(key, value, 'NX');
    }
    if (ttl) {
      commander.expire(key, ttl, 'NX');
    }
  }

  protected static async connectClient(
    client: { connect: () => Promise<void>; disconnect: () => void },
    options: {
      dataModuleName: string;
      failOnConnectionError: boolean;
      logger: LoggerService;
    },
    verifyConnection?: () => Promise<void>
  ): Promise<void> {
    const { dataModuleName, failOnConnectionError, logger } = options;
    try {
      logger.info(
        `[RedisStoreService][${dataModuleName}]: Connecting to Redis...`
      );
      await client.connect();
      if (verifyConnection) {
        await verifyConnection();
      }
      logger.info(
        `[RedisStoreService][${dataModuleName}]: Connected to Redis successfully.`
      );
    } catch (err) {
      logger.error(
        `[RedisStoreService][${dataModuleName}]: Error connecting to Redis:`,
        err
      );
      if (failOnConnectionError) {
        throw err;
      }
      client.disconnect();
    }
  }

  static async createClient(
    config: AppConfig,
    options: { dataModuleName: string; logger: LoggerService }
  ): Promise<Redis.default | Cluster> {
    const { dataModuleName, logger } = options;
    const moduleConfig = config.data[dataModuleName] as AppConfigDataNoSQL;
    const settings = RedisStoreService.getConnectionSettings(moduleConfig);
    const connectionOptions = {
      dataModuleName,
      failOnConnectionError: settings.failOnConnectionError,
      logger
    };
    if (moduleConfig.clusterMode) {
      const client = RedisStoreService.createClusterClient(settings);
      await RedisStoreService.connectClient(client, connectionOptions);
      return client;
    }
    if (moduleConfig.sentinelMode) {
      const client = RedisStoreService.createSentinelClient(
        moduleConfig,
        settings
      );
      client.on('error', (error: unknown) => {
        logger.error(error, `[RedisStoreService][${dataModuleName}]: Error.`);
      });
      await RedisStoreService.connectClient(client, connectionOptions);
      return client;
    }
    const client = RedisStoreService.createStandaloneClient(settings);
    await RedisStoreService.connectClient(
      client,
      connectionOptions,
      async () => {
        // a string, since the server can return something else than ioredis types it as
        const pingResult: string = await client.ping();
        if (pingResult !== 'PONG') {
          throw new ApplicationError(
            `Invalid ping result: ${String(pingResult)}. Expected PONG`
          );
        }
      }
    );
    return client;
  }

  protected static createClusterClient(
    settings: RedisConnectionSettings
  ): Cluster {
    const { failOnConnectionError, host, password, port, type, user } =
      settings;
    const ClusterConstructor =
      type === NoSQLType.Valkey ? Valkey.Cluster : Cluster;
    const client = new ClusterConstructor(
      RedisStoreService.getNodeList(host, port),
      {
        ...(failOnConnectionError
          ? {}
          : { clusterRetryStrategy: RedisStoreService.createRetryStrategy() }),
        lazyConnect: true,
        redisOptions: { password, username: user }
      }
    );
    return client as Cluster;
  }

  protected static createRetryStrategy(): () => number | null {
    let lastRetryAt = Date.now();
    return (): number | null => {
      const now = Date.now();
      // 1 minute retry interval
      if (Math.abs(lastRetryAt - now) > RETRY_INTERVAL_MS) {
        lastRetryAt = now;
        return RETRY_INTERVAL_TIMER_MS;
      }
      return null;
    };
  }

  protected static createSentinelClient(
    moduleConfig: AppConfigDataNoSQL,
    settings: RedisConnectionSettings
  ): Redis.default {
    const {
      sentinelMasterName,
      sentinelPassword,
      sentinelRole,
      usePasswordForSentinelPassword
    } = moduleConfig;
    const { failOnConnectionError, host, password, port, type, user } =
      settings;
    const SentinelConstructor =
      type === NoSQLType.Valkey ? Valkey.default : Redis.default;
    let sentinelPasswordActual: string | undefined;
    if (sentinelPassword?.length) {
      sentinelPasswordActual = sentinelPassword;
    } else if (usePasswordForSentinelPassword) {
      sentinelPasswordActual = password;
    }
    const client = new SentinelConstructor({
      ...(failOnConnectionError
        ? {}
        : {
            maxRetriesPerRequest: 0,
            sentinelRetryStrategy: RedisStoreService.createRetryStrategy()
          }),
      lazyConnect: true,
      name: sentinelMasterName || DEFAULT_SENTINEL_MASTER_NAME,
      password,
      role: sentinelRole || DEFAULT_SENTINEL_ROLE,
      sentinels: RedisStoreService.getNodeList(host, port),
      sentinelPassword: sentinelPasswordActual,
      username: user
    });
    return client as Redis.default;
  }

  protected static createStandaloneClient(
    settings: RedisConnectionSettings
  ): Redis.default {
    const { failOnConnectionError, host, password, port, type, user } =
      settings;
    const ClientConstructor =
      type === NoSQLType.Valkey ? Valkey.default : Redis.default;
    const client = new ClientConstructor({
      ...(failOnConnectionError
        ? {}
        : {
            maxRetriesPerRequest: 0,
            retryStrategy: RedisStoreService.createRetryStrategy()
          }),
      host,
      lazyConnect: true,
      password,
      port,
      username: user
    });
    return client as Redis.default;
  }

  createTransaction(): string {
    const transactionId = crypto.randomUUIDv7();
    this.transactions[transactionId] = {
      commanders: new Map(),
      values: new Map()
    };
    return transactionId;
  }

  async delete(
    handle: string | string[],
    options?: StoreDeleteOptions
  ): Promise<number> {
    const { client, clusterMode, storeKey, useHashmap } = this;
    const { transactionId } = options || ({} as StoreDeleteOptions);
    const handles = Array.isArray(handle) ? handle : [handle];
    if (transactionId) {
      const transactionValues = this.getTransaction(transactionId).values;
      // the transaction runs in endTransaction, so the count is of the entries that exist when the command is queued
      const existencePromises: Promise<boolean>[] = [];
      for (const handleItem of handles) {
        const queuedValue = transactionValues.get(handleItem);
        existencePromises.push(
          typeof queuedValue === 'undefined'
            ? this.get<boolean>(handleItem, { withValues: false })
            : Promise.resolve(queuedValue !== null)
        );
        transactionValues.set(handleItem, null);
        if (useHashmap) {
          this.getTransactionCommander(transactionId, storeKey).hdel(
            storeKey,
            handleItem
          );
          continue;
        }
        const key = this.getFullKey(handleItem);
        this.getTransactionCommander(transactionId, key).del(key);
      }
      let count = 0;
      const existenceResults = await Promise.all(existencePromises);
      for (const exists of existenceResults) {
        count += Number(exists);
      }
      return count;
    }
    if (useHashmap) {
      return await client.hdel(storeKey, ...handles);
    }
    const keys: string[] = [];
    for (const handleItem of handles) {
      keys.push(this.getFullKey(handleItem));
    }
    if (!clusterMode) {
      return await client.del(keys);
    }
    const keysBySlot = new Map<number, string[]>();
    for (const key of keys) {
      const slot = this.getHashSlot(key);
      const slotKeys = keysBySlot.get(slot) || [];
      slotKeys.push(key);
      keysBySlot.set(slot, slotKeys);
    }
    const deletePromises: Promise<number>[] = [];
    const slotKeyGroups = keysBySlot.values();
    for (const slotKeys of slotKeyGroups) {
      deletePromises.push(client.del(slotKeys));
    }
    const deletedCounts = await Promise.all(deletePromises);
    let deletedCount = 0;
    for (const count of deletedCounts) {
      deletedCount += count;
    }
    return deletedCount;
  }

  async endTransaction(transactionId: string): Promise<void> {
    const { commanders } = this.getTransaction(transactionId);
    delete this.transactions[transactionId];
    const execPromises: Promise<[Error | null, unknown][] | null>[] = [];
    const groupKeys: (number | string)[] = [];
    for (const transactionEntry of commanders) {
      const [groupKey, commander] = transactionEntry;
      execPromises.push(commander.exec());
      groupKeys.push(groupKey);
    }
    const execResults = await Promise.all(execPromises);
    const failedGroupKeys: (number | string)[] = [];
    for (let i = 0; i < execResults.length; i++) {
      // EXEC only returns null when a WATCHed key changed, and the store never uses WATCH
      const execResult = execResults[i]!;
      for (const commandResult of execResult) {
        const [commandError] = commandResult;
        if (commandError) {
          failedGroupKeys.push(groupKeys[i]);
          break;
        }
      }
    }
    if (failedGroupKeys.length > 0) {
      throw new ApplicationError(
        `[RedisStoreService][Error]: Transaction with id "${transactionId}" failed for the ${this.clusterMode ? 'hash slots' : 'store'}: ${failedGroupKeys.join(', ')}.`
      );
    }
  }

  async get<Value = unknown>(
    handle: string,
    options?: GetOptions
  ): Promise<Value> {
    const { client, storeKey, useHashmap } = this;
    const { parseToJSON, transactionId, withValues } =
      options || ({} as GetOptions);
    const queuedValue = transactionId
      ? this.getTransaction(transactionId).values.get(handle)
      : undefined;
    if (withValues || typeof withValues === 'undefined') {
      let value = queuedValue;
      if (typeof value === 'undefined') {
        value = useHashmap
          ? await client.hget(storeKey, handle)
          : await client.get(this.getFullKey(handle));
      }
      return parseToJSON && typeof value === 'string'
        ? JSON.parse(value)
        : (value as Value);
    }
    let exists = queuedValue !== null;
    if (typeof queuedValue === 'undefined') {
      exists = Boolean(
        useHashmap
          ? await client.hexists(storeKey, handle)
          : await client.exists(this.getFullKey(handle))
      );
    }
    return exists as Value;
  }

  protected static getConnectionSettings(
    moduleConfig: AppConfigDataNoSQL
  ): RedisConnectionSettings {
    const {
      failOnConnectionError = true,
      host,
      password,
      port,
      type,
      user
    } = moduleConfig;
    return {
      failOnConnectionError,
      host: host || '0.0.0.0',
      // oxlint-disable-next-line typescript/no-unnecessary-condition -- Incorrect type defined by another npm package.
      password: password?.length ? password : undefined,
      port: port || DEFAULT_REDIS_SERVER_PORT,
      type,
      user: user?.length ? user : undefined
    };
  }

  protected getFullKey(handle: string): string {
    const { storeDelimiter, storeKey } = this.configProvider.config.data[
      this.dataModuleName
    ] as AppConfigDataNoSQL;
    return `${storeKey}${storeDelimiter || Constants.DEFAULT_STORE_DELIMITER}${handle}`;
  }

  // HSCAN returns the fields and their values in one list - field, value, field, value...
  protected getHashFieldsAndValues(fieldsAndValues: string[]): ScanValue[] {
    const values: ScanValue[] = [];
    for (let i = 0; i < fieldsAndValues.length; i += 2) {
      values.push({ field: fieldsAndValues[i], value: fieldsAndValues[i + 1] });
    }
    return values;
  }

  // Redis Cluster's hash slot of a key: the CRC16 (XMODEM) of its hash tag, or of the whole key, modulo 16384
  protected getHashSlot(key: string): number {
    const tagStart = key.indexOf('{');
    const tagEnd = tagStart === -1 ? -1 : key.indexOf('}', tagStart + 1);
    const hashedKey =
      tagEnd > tagStart + 1 ? key.slice(tagStart + 1, tagEnd) : key;
    let crc = 0;
    for (const byte of Buffer.from(hashedKey)) {
      crc ^= byte << BITS_IN_A_BYTE;
      for (let bit = 0; bit < BITS_IN_A_BYTE; bit++) {
        crc = crc & CRC16_HIGH_BIT ? (crc << 1) ^ CRC16_POLYNOMIAL : crc << 1;
        crc &= CRC16_MASK;
      }
    }
    return crc % CLUSTER_HASH_SLOT_COUNT;
  }

  static getNodeList(
    host: string,
    port: number
  ): { host: string; port: number }[] {
    const hostList = host.split(',');
    const portList = `${port}`.split(',');
    return hostList.map((hostAddress, hostIndex) => {
      return {
        host: hostAddress,
        port: Number.parseInt(portList[hostIndex] || portList[0], 10)
      };
    });
  }

  protected getTransaction(transactionId: string): RedisStoreTransaction {
    const transaction = this.transactions[transactionId];
    if (!transaction) {
      throw new ApplicationError(
        `[RedisStoreService][Error]: Transaction with id "${transactionId}" not found.`
      );
    }
    return transaction;
  }

  protected getTransactionCommander(
    transactionId: string,
    key: string
  ): ChainableCommander {
    const { client, clusterMode, storeKey } = this;
    const { commanders } = this.getTransaction(transactionId);
    const groupKey = clusterMode ? this.getHashSlot(key) : storeKey;
    const commander = commanders.get(groupKey) || client.multi();
    commanders.set(groupKey, commander);
    return commander;
  }

  protected async getValuesForKeys(keys: string[]): Promise<ScanValue[]> {
    const { client } = this;
    const values: ScanValue[] = [];
    for (const key of keys) {
      const value = await client.get(key);
      if (value === null) {
        continue;
      }
      values.push({ field: key, value });
    }
    return values;
  }

  async increment(handle: string): Promise<number> {
    const { client, storeKey, useHashmap } = this;
    if (useHashmap) {
      return await client.hincrby(storeKey, handle, 1);
    }
    return await client.incr(this.getFullKey(handle));
  }

  protected parseScanValues(
    values: ScanValue[],
    parseToJSON?: boolean
  ): unknown[] {
    const parsedValues: unknown[] = [];
    for (const item of values) {
      const { value } = item;
      parsedValues.push(parseToJSON ? JSON.parse(value) : value);
    }
    return parsedValues;
  }

  async scan<Values = unknown[]>(
    handle: string,
    options: ScanOptions
  ): Promise<{ cursor: number; nodeIndex: number; values: Values }> {
    const {
      count,
      cursor: optCursor,
      nodeIndex: optNodeIndex,
      parseToJSON,
      scanAll,
      withValues
    } = options;
    const { client, useHashmap } = this;
    const getValues = typeof withValues === 'undefined' || withValues === true;
    // SCAN on a cluster client runs on a single node, so the keys of a cluster are scanned node by node
    const scanClients: (Redis.default | Cluster)[] =
      useHashmap || !('nodes' in client)
        ? [client]
        : client
            .nodes('master')
            .sort((node0, node1) =>
              `${node0.options.host}:${node0.options.port}`.localeCompare(
                `${node1.options.host}:${node1.options.port}`
              )
            );
    const lastNodeIndex = scanClients.length - 1;
    const handles: string[] = [];
    const values: ScanValue[] = [];
    let cursor = 0;
    let nodeIndex = 0;
    if (scanAll) {
      // the non-hashmap full scan doesn't use COUNT
      const scanAllCount = useHashmap ? count : undefined;
      for (const scanClient of scanClients) {
        do {
          const stepData = await this.scanStep({
            client: scanClient,
            count: scanAllCount,
            cursor,
            getValues,
            handle
          });
          cursor = stepData.cursor;
          handles.push(...stepData.handles);
          values.push(...stepData.values);
        } while (cursor !== 0);
      }
    } else {
      if (typeof count === 'undefined') {
        throw new ApplicationError(
          'The "count" options is required when the "findAll" options is not positive.'
        );
      }
      nodeIndex = optNodeIndex || 0;
      let stepData = await this.scanStep({
        client: scanClients[nodeIndex],
        count,
        cursor: optCursor || 0,
        getValues,
        handle
      });
      handles.push(...stepData.handles);
      values.push(...stepData.values);
      // a returned cursor of 0 means the end of the scan of all nodes, not only of the current one
      while (stepData.cursor === 0 && nodeIndex < lastNodeIndex) {
        nodeIndex++;
        stepData = await this.scanStep({
          client: scanClients[nodeIndex],
          count,
          cursor: 0,
          getValues,
          handle
        });
        handles.push(...stepData.handles);
        values.push(...stepData.values);
      }
      cursor = stepData.cursor;
    }
    return {
      cursor,
      nodeIndex,
      values: (getValues
        ? this.parseScanValues(values, parseToJSON)
        : handles) as Values
    };
  }

  protected async scanStep(options: {
    client: Redis.default | Cluster;
    count?: number;
    cursor: number;
    getValues: boolean;
    handle: string;
  }): Promise<{ cursor: number; handles: string[]; values: ScanValue[] }> {
    const { storeKey, useHashmap } = this;
    const { client, count, cursor, getValues, handle } = options;
    const handles: string[] = [];
    if (useHashmap) {
      const [newCursor, fieldsAndValues] =
        typeof count === 'undefined'
          ? await client.hscan(storeKey, cursor, 'MATCH', handle)
          : await client.hscan(
              storeKey,
              cursor,
              'MATCH',
              handle,
              'COUNT',
              count
            );
      const hashValues = this.getHashFieldsAndValues(fieldsAndValues);
      if (!getValues) {
        for (const hashValue of hashValues) {
          handles.push(hashValue.field);
        }
      }
      return {
        cursor: Number.parseInt(newCursor, 10),
        handles,
        values: getValues ? hashValues : []
      };
    }
    const pattern = this.getFullKey(handle);
    const [newCursor, newKeys] =
      typeof count === 'undefined'
        ? await client.scan(cursor, 'MATCH', pattern)
        : await client.scan(cursor, 'MATCH', pattern, 'COUNT', count);
    if (!getValues) {
      const keyPrefixLength = this.getFullKey('').length;
      for (const key of newKeys) {
        handles.push(key.slice(keyPrefixLength));
      }
    }
    return {
      cursor: Number.parseInt(newCursor, 10),
      handles,
      values: getValues ? await this.getValuesForKeys(newKeys) : []
    };
  }

  // returns false when onConflict forbids overwriting and the handle already has a value
  async set<Entry = unknown>(
    handle: string,
    entry: Entry,
    options?: SetOptions
  ): Promise<boolean> {
    const { client, configProvider, dataModuleName, storeKey, useHashmap } =
      this;
    const { defaultTTL } = configProvider.config.data[
      dataModuleName
    ] as AppConfigDataNoSQL;
    const {
      keepTTL,
      onConflict = DataSaveOnConflict.Update,
      transactionId,
      ttl
    } = options || ({} as SetOptions);
    const key = useHashmap ? storeKey : this.getFullKey(handle);
    // a transaction only queues its writes, so it can't tell whether a value was already there
    const overwrite =
      Boolean(transactionId) || onConflict === DataSaveOnConflict.Update;
    const valueToSet =
      typeof entry === 'string' ? entry : JSON.stringify(entry);
    const commander = transactionId
      ? this.getTransactionCommander(transactionId, key)
      : client.multi();
    this.addSetCommands(commander, {
      handle,
      keepTTL,
      overwrite,
      ttl: ttl || defaultTTL,
      value: valueToSet
    });
    if (transactionId) {
      this.getTransaction(transactionId).values.set(handle, valueToSet);
      return true;
    }
    // EXEC only returns null when a WATCHed key changed, and the store never uses WATCH
    const execResults = (await commander.exec())!;
    for (const commandResult of execResults) {
      const [commandError] = commandResult;
      if (commandError) {
        throw new ApplicationError(
          `[RedisStoreService][Error]: Value not set for handle "${handle}". Error: ${commandError.message}`
        );
      }
    }
    // SET with NX returns null and HSETNX returns 0 when they write nothing
    const [[, setResult]] = execResults;
    return overwrite || Boolean(setResult);
  }

  async transaction<Result>(
    run: (transactionId: string) => Promise<Result>
  ): Promise<Result> {
    const transactionId = this.createTransaction();
    let result: Result;
    try {
      result = await run(transactionId);
    } catch (error) {
      // the queued commands are only sent to the server on exec, so dropping them discards the transaction
      delete this.transactions[transactionId];
      throw error;
    }
    await this.endTransaction(transactionId);
    return result;
  }
}
