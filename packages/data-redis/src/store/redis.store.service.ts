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

import Redis, { ChainableCommander, Cluster, RedisOptions } from 'ioredis';
import Valkey, { ClusterOptions as ValkeyClusterOptions } from 'iovalkey';
import { v4 as uuid } from 'uuid';

import { Constants } from '../common/definitions/common.constants.js';

import {
  GetOptions,
  ScanOptions,
  SetOptions,
  StoreDeleteOptions
} from './redis.store.definitions.js';

const DEFAULT_REDIS_SERVER_PORT = 6379;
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

  static async createClient(
    config: AppConfig,
    options: { dataModuleName: string; logger: LoggerService }
  ): Promise<Redis.default | Cluster> {
    const { dataModuleName, logger } = options;
    const {
      clusterMode,
      failOnConnectionError = true,
      host,
      password,
      port,
      sentinelMasterName,
      sentinelMode,
      sentinelPassword,
      sentinelRole,
      type,
      usePasswordForSentinelPassword,
      user
    } = config.data[dataModuleName] as AppConfigDataNoSQL;
    const actualHost = host || '0.0.0.0';
    // oxlint-disable-next-line typescript/no-unnecessary-condition -- Incorrect type defined by another npm package.
    const actualPassword = password?.length ? password : undefined;
    const actualPort = port || DEFAULT_REDIS_SERVER_PORT;
    const actualUser = user?.length ? user : undefined;
    const clientOptions: {
      clusterRetryStrategy?: ValkeyClusterOptions['clusterRetryStrategy'];
      maxRetriesPerRequest?: RedisOptions['maxRetriesPerRequest'];
      retryStrategy?: RedisOptions['retryStrategy'];
      sentinelRetryStrategy?: RedisOptions['sentinelRetryStrategy'];
    } = {};
    let lastRetryAt = Date.now();
    const retryMethod = (): number | null => {
      const now = Date.now();
      // 1 minute retry interval
      if (Math.abs(lastRetryAt - now) > RETRY_INTERVAL_MS) {
        lastRetryAt = now;
        return RETRY_INTERVAL_TIMER_MS;
      }
      return null;
    };
    if (clusterMode) {
      if (!failOnConnectionError) {
        clientOptions.clusterRetryStrategy = retryMethod;
      }
      const ClusterConstructor =
        type === NoSQLType.Valkey ? Valkey.Cluster : Cluster;
      const client = new ClusterConstructor(
        RedisStoreService.getNodeList(actualHost, actualPort),
        {
          ...clientOptions,
          lazyConnect: true,
          redisOptions: { password: actualPassword, username: actualUser }
        }
      );
      try {
        logger.info(
          `[RedisStoreService][${dataModuleName}]: Connecting to Redis...`
        );
        await client.connect();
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
      return client as Cluster;
    }
    if (sentinelMode) {
      if (!failOnConnectionError) {
        clientOptions.maxRetriesPerRequest = 0;
        clientOptions.sentinelRetryStrategy = retryMethod;
      }
      const SentinelConstructor =
        type === NoSQLType.Valkey ? Valkey.default : Redis.default;
      let sentinelPasswordActual: string | undefined;
      if (sentinelPassword?.length) {
        sentinelPasswordActual = sentinelPassword;
      } else if (usePasswordForSentinelPassword) {
        sentinelPasswordActual = actualPassword;
      }
      const client = new SentinelConstructor({
        ...clientOptions,
        lazyConnect: true,
        name: sentinelMasterName || 'mymaster',
        password: actualPassword,
        role: sentinelRole || 'master',
        sentinels: RedisStoreService.getNodeList(actualHost, actualPort),
        sentinelPassword: sentinelPasswordActual,
        username: actualUser
      });
      client.on('error', (error: unknown) => {
        logger.error(`[RedisStoreService][${dataModuleName}]: Error:`, error);
      });
      try {
        logger.info(
          `[RedisStoreService][${dataModuleName}]: Connecting to Redis...`
        );
        await client.connect();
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
      return client as Redis.default;
    }
    if (!failOnConnectionError) {
      clientOptions.maxRetriesPerRequest = 0;
      clientOptions.retryStrategy = retryMethod;
    }
    const ClientConstructor =
      type === NoSQLType.Valkey ? Valkey.default : Redis.default;
    const client = new ClientConstructor({
      ...clientOptions,
      host: actualHost,
      lazyConnect: true,
      password: actualPassword,
      port: actualPort,
      username: actualUser
    });
    try {
      logger.info(
        `[RedisStoreService][${dataModuleName}]: Connecting to Redis...`
      );
      await client.connect();
      // a string, since the server can return something else than ioredis types it as
      const pingResult: string = await client.ping();
      if (pingResult !== 'PONG') {
        throw new ApplicationError(
          `Invalid ping result: ${String(pingResult)}. Expected PONG`
        );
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

  // TODO: support scan from transaction data
  // TODO: optimize this method to reduce branches, ugly conidtional statements and repeatability
  async scan<Values = unknown[]>(
    handle: string,
    options: ScanOptions
  ): Promise<{ cursor: number; values: Values }> {
    const { client, storeDelimiter, storeKey, useHashmap } = this;
    const {
      count,
      cursor: optCursor,
      parseToJSON,
      scanAll,
      withValues
    } = options;
    const getValues = typeof withValues === 'undefined' || withValues === true;
    const values: { field: string; value: string }[] = [];
    let cursor = 0;
    let keys: string[] = [];
    let parsedValues: unknown[] = [];
    if (scanAll) {
      if (useHashmap) {
        // TODO: remove repeating code
        // oxlint-disable-next-line typescript/no-unnecessary-condition -- As God intended.
        while (true) {
          // HSCAN returns the fields and their values in one list - field, value, field, value...
          const [newCursor, fieldsAndValues] = await client.hscan(
            storeKey,
            cursor,
            'MATCH',
            handle,
            ...((typeof count === 'undefined' ? [] : ['COUNT', count]) as [
              'COUNT',
              number
            ])
          );
          cursor = Number.parseInt(newCursor, 10);
          // TODO: remove repeating code
          for (let i = 0; i < fieldsAndValues.length; i += 2) {
            if (getValues) {
              values.push({
                field: fieldsAndValues[i],
                value: fieldsAndValues[i + 1]
              });
              continue;
            }
            keys.push(fieldsAndValues[i]);
          }
          if (cursor === 0) {
            break;
          }
        }
      } else {
        // TODO: remove repeating code
        // oxlint-disable-next-line typescript/no-unnecessary-condition -- As God intended.
        while (true) {
          const [newCursor, newKeys] = await client.scan(
            cursor,
            'MATCH',
            `${storeKey}${storeDelimiter}${handle}`
          );
          cursor = Number.parseInt(newCursor, 10);
          if (getValues) {
            for (const i in newKeys) {
              const key = newKeys[i];
              const value = await client.get(key);
              if (value === null) {
                continue;
              }
              values.push({ field: key, value });
            }
          } else {
            keys = keys.concat(newKeys!);
          }
          if (cursor === 0) {
            break;
          }
        }
      }
    } else {
      if (typeof count === 'undefined') {
        throw new ApplicationError(
          'The "count" options is required when the "findAll" options is not positive.'
        );
      }
      // TODO: remove repeating code
      if (useHashmap) {
        // HSCAN returns the fields and their values in one list - field, value, field, value...
        const [newCursor, fieldsAndValues] = await client.hscan(
          storeKey,
          optCursor || 0,
          'MATCH',
          handle,
          'COUNT',
          count
        );
        cursor = Number.parseInt(newCursor, 10);
        // TODO: remove repeating code
        for (let i = 0; i < fieldsAndValues.length; i += 2) {
          if (getValues) {
            values.push({
              field: fieldsAndValues[i],
              value: fieldsAndValues[i + 1]
            });
            continue;
          }
          keys.push(fieldsAndValues[i]);
        }
      } else {
        const [newCursor, newKeys] = await client.scan(
          optCursor || 0,
          'MATCH',
          `${storeKey}${storeDelimiter}${handle}`,
          'COUNT',
          count
        );
        cursor = Number.parseInt(newCursor, 10);
        // TODO: remove repeating code
        if (getValues) {
          for (const i in newKeys) {
            const key = newKeys[i];
            const value = await client.get(key);
            if (value === null) {
              continue;
            }
            values.push({ field: key, value });
          }
        } else {
          keys = keys.concat(newKeys!);
        }
      }
    }
    if (parseToJSON) {
      for (const i in values) {
        const { value } = values[i];
        if (typeof value === 'string') {
          parsedValues.push(JSON.parse(value));
          continue;
        }
        parsedValues.push(value);
      }
    } else {
      parsedValues = values.map(({ value }) => value);
    }
    return { cursor, values: parsedValues as Values };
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
