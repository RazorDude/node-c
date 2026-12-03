import { Inject, Injectable } from '@nestjs/common';

import {
  AppConfig,
  AppConfigDataNoSQL,
  ApplicationError,
  ConfigProviderService,
  Constants as CoreConstants,
  GenericObject,
  LoggerService,
  NoSQLType
} from '@node-c/core';

import Redis, { ChainableCommander, Cluster } from 'ioredis';
import Valkey from 'iovalkey';
import { v4 as uuid } from 'uuid';

import { Constants } from '../common/definitions/common.constants.js';

import {
  GetOptions,
  RedisConnectionSettings,
  ScanOptions,
  ScanValue,
  SetOptions,
  StoreDeleteOptions
} from './redis.store.definitions.js';

const DEFAULT_REDIS_SERVER_PORT = 6379;
const DEFAULT_SENTINEL_MASTER_NAME = 'mymaster';
const DEFAULT_SENTINEL_ROLE = 'master';
const RETRY_INTERVAL_TIMER_MS = 500;
const RETRY_INTERVAL_MS = 60_000;

// TODO: support switching between hashmap and non-hashmap methods (e.g. hget/get) on the method basis, rather than
// for the whole store
// TODO: support sets
@Injectable()
export class RedisStoreService {
  protected defaultTTL?: number;
  protected storeDelimiter: string;
  protected storeKey: string;
  // a transaction is removed when it ends
  protected transactions: GenericObject<ChainableCommander | undefined>;
  protected useHashmap: boolean;

  constructor(
    protected configProvider: ConfigProviderService,
    @Inject(Constants.REDIS_CLIENT)
    protected client: Redis.default | Cluster,
    @Inject(CoreConstants.DATA_MODULE_NAME)
    protected dataModuleName: string,
    protected logger: LoggerService
  ) {
    const { defaultTTL, storeDelimiter, storeKey, useHashmap } = configProvider
      .config.data[dataModuleName] as AppConfigDataNoSQL;
    this.defaultTTL = defaultTTL;
    this.storeDelimiter = storeDelimiter || Constants.DEFAULT_STORE_DELIMITER;
    this.storeKey = storeKey;
    this.transactions = {};
    this.useHashmap = typeof useHashmap === 'undefined' ? true : useHashmap;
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
        logger.error(`[RedisStoreService][${dataModuleName}]: Error:`, error);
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
    const transactionId = uuid();
    this.transactions[transactionId] = this.client.multi();
    return transactionId;
  }

  async delete(
    handle: string | string[],
    options?: StoreDeleteOptions
  ): Promise<number> {
    const { client, storeDelimiter, storeKey, transactions, useHashmap } = this;
    const { transactionId } = options || ({} as StoreDeleteOptions);
    const handles = Array.isArray(handle) ? handle : [handle];
    if (transactionId) {
      const transaction = transactions[transactionId];
      if (!transaction) {
        throw new ApplicationError(
          `[RedisStoreService][Error]: Transaction with id "${transactionId}" not found.`
        );
      }
      transactions[transactionId] = useHashmap
        ? transaction.hdel(storeKey, ...handles)
        : transaction.del(
            handles.map(
              (handleItem) => `${storeKey}${storeDelimiter}${handleItem}`
            )
          );
      // TODO: return the actual amount
      return 0;
    }
    return useHashmap
      ? await client.hdel(storeKey, ...handles)
      : await client.del(
          handles.map(
            (handleItem) => `${storeKey}${storeDelimiter}${handleItem}`
          )
        );
  }

  async endTransaction(transactionId: string): Promise<void> {
    const { transactions } = this;
    const transaction = transactions[transactionId];
    if (!transaction) {
      throw new ApplicationError(
        `[RedisStoreService][Error]: Transaction with id "${transactionId}" not found.`
      );
    }
    // TODO: how will we know whether it's successful or not?
    await transaction.exec();
    delete transactions[transactionId];
  }

  // TODO: support get from transaction data
  async get<Value = unknown>(
    handle: string,
    options?: GetOptions
  ): Promise<Value> {
    const { client, storeDelimiter, storeKey, useHashmap } = this;
    const { parseToJSON, withValues } = options || ({} as GetOptions);
    if (withValues || typeof withValues === 'undefined') {
      const value = useHashmap
        ? await client.hget(storeKey, handle)
        : await client.get(`${storeKey}${storeDelimiter}${handle}`);
      return parseToJSON && typeof value === 'string'
        ? JSON.parse(value)
        : (value as Value);
    }
    if (useHashmap) {
      return Boolean(await client.hexists(storeKey, handle)) as Value;
    }
    return Boolean(
      await client.exists(`${storeKey}${storeDelimiter}${handle}`)
    ) as Value;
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

  // HSCAN returns the fields and their values in one list - field, value, field, value...
  protected getHashFieldsAndValues(fieldsAndValues: string[]): ScanValue[] {
    const values: ScanValue[] = [];
    for (let i = 0; i < fieldsAndValues.length; i += 2) {
      values.push({ field: fieldsAndValues[i], value: fieldsAndValues[i + 1] });
    }
    return values;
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

  // TODO: support scan from transaction data
  // TODO: optimize this method to reduce branches, ugly conidtional statements and repeatability
  async scan<Values = unknown[]>(
    handle: string,
    options: ScanOptions
  ): Promise<{ cursor: number; values: Values }> {
    const {
      count,
      cursor: optCursor,
      parseToJSON,
      scanAll,
      withValues
    } = options;
    const getValues = typeof withValues === 'undefined' || withValues === true;
    const values: ScanValue[] = [];
    let cursor = 0;
    if (scanAll) {
      // the non-hashmap full scan doesn't use COUNT
      const scanAllCount = this.useHashmap ? count : undefined;
      do {
        const stepData = await this.scanStep({
          count: scanAllCount,
          cursor,
          getValues,
          handle
        });
        cursor = stepData.cursor;
        values.push(...stepData.values);
      } while (cursor !== 0);
    } else {
      if (typeof count === 'undefined') {
        throw new ApplicationError(
          'The "count" options is required when the "findAll" options is not positive.'
        );
      }
      const stepData = await this.scanStep({
        count,
        cursor: optCursor || 0,
        getValues,
        handle
      });
      cursor = stepData.cursor;
      values.push(...stepData.values);
    }
    return {
      cursor,
      values: this.parseScanValues(values, parseToJSON) as Values
    };
  }

  protected async scanStep(options: {
    count?: number;
    cursor: number;
    getValues: boolean;
    handle: string;
  }): Promise<{ cursor: number; values: ScanValue[] }> {
    const { client, storeDelimiter, storeKey, useHashmap } = this;
    const { count, cursor, getValues, handle } = options;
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
      return {
        cursor: Number.parseInt(newCursor, 10),
        values: getValues ? this.getHashFieldsAndValues(fieldsAndValues) : []
      };
    }
    const pattern = `${storeKey}${storeDelimiter}${handle}`;
    const [newCursor, newKeys] =
      typeof count === 'undefined'
        ? await client.scan(cursor, 'MATCH', pattern)
        : await client.scan(cursor, 'MATCH', pattern, 'COUNT', count);
    return {
      cursor: Number.parseInt(newCursor, 10),
      values: getValues ? await this.getValuesForKeys(newKeys) : []
    };
  }

  // TODO: fix hExpire
  // TODO: optimize this method to reduce branches, ugly conidtional statements and repeatability
  async set<Entry = unknown>(
    handle: string,
    entry: Entry,
    options?: SetOptions
  ): Promise<void> {
    const {
      client,
      defaultTTL,
      storeDelimiter,
      storeKey,
      transactions,
      useHashmap
    } = this;
    const { transactionId, ttl } = options || ({} as SetOptions);
    const actualTTL = ttl || defaultTTL;
    const valueToSet =
      typeof entry === 'string' ? entry : JSON.stringify(entry);
    if (transactionId) {
      const transaction = transactions[transactionId];
      if (!transaction) {
        throw new ApplicationError(
          `[RedisStoreService][Error]: Transaction with id "${transactionId}" not found.`
        );
      }
      if (useHashmap) {
        transactions[transactionId] = transaction.hset(
          this.storeKey,
          handle,
          valueToSet
        );
        // if (actualTTL) {
        //   transactions[transactionId] = transactions[transactionId].hExpire(this.storeKey, handle, actualTTL, 'NX');
        // }
      } else {
        const fullKey = `${storeKey}${storeDelimiter}${handle}`;
        let updatedTransaction = transaction.set(fullKey, valueToSet);
        if (actualTTL) {
          updatedTransaction = updatedTransaction.expire(
            fullKey,
            actualTTL,
            'NX'
          );
        }
        transactions[transactionId] = updatedTransaction;
      }
      return;
    }
    let result: unknown;
    if (useHashmap) {
      result = await client.hset(storeKey, handle, valueToSet);
      // if (actualTTL) {
      //   await client.hexpire(storeKey, handle, actualTTL, 'NX');
      // // await client.expire(storeKey, actualTTL, 'NX');
      // }
    } else {
      const fullKey = `${storeKey}${storeDelimiter}${handle}`;
      result = await client.set(fullKey, valueToSet);
      if (actualTTL) {
        await client.expire(fullKey, actualTTL, 'NX');
      }
    }
    // HSET returns the number of added fields, which is 0 when an existing field is overwritten
    if (useHashmap ? typeof result !== 'number' : result !== 'OK') {
      throw new ApplicationError(
        `[RedisStoreService][Error]: Value not set for handle "${handle}". Result: ${String(result)}`
      );
    }
  }
}
