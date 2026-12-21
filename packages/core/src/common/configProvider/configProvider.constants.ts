import {
  AppConfigFromEnvKeys,
  AppConfigFromEnvKeysParentNames,
  RDBType
} from './configProvider.definitions.js';

/**
 * This object contains the names of the fields within the modules, by module category.
 */
export const APP_CONFIG_FROM_ENV_KEYS: AppConfigFromEnvKeys = {
  API: {
    HTTP: {
      API_KEY: 'apiKey',
      API_SECRET: 'apiSecret',
      HOSTNAME: 'hostname',
      PORT: 'port'
    },
    REST: {
      API_KEY: 'apiKey',
      API_SECRET: 'apiSecret',
      HOSTNAME: 'hostname',
      PORT: 'port'
    }
  },
  DOMAIN: {
    IAM: {
      JWT_ACCESS_SECRET: 'jwtAccessSecret',
      JWT_ID_SECRET: 'jwtIdSecret',
      JWT_REFRESH_SECRET: 'jwtRefreshSecret'
    }
  },
  DATA: {
    NOSQL: {
      HOST: 'host',
      PASSWORD: 'password',
      SENTINEL_PASSWORD: 'sentinelPassword',
      PORT: 'port',
      USER: 'user'
    },
    RDB: {
      DATABASE_NAME: 'database',
      HOST: 'host',
      PASSWORD: 'password',
      PORT: 'port',
      USER: 'user'
    }
  }
};

/**
 * This object contains the names of the module categories and the modules themselves.
 *
 * The module names here are examples, corresponding to the object above.
 *
 * In order for this to work, each module in the .env files should have a key ending with
 *
 * _MODULE_TYPE, whose value correesponds to the values define in the 'children' here.
 */
export const APP_CONFIG_FROM_ENV_KEYS_PARENT_NAMES: AppConfigFromEnvKeysParentNames =
  {
    API: {
      children: {
        HTTP: 'http',
        REST: 'rest'
      },
      name: 'api'
    },
    DOMAIN: {
      children: {
        IAM: 'iam'
      },
      name: 'domain'
    },
    DATA: {
      children: {
        DB: 'db',
        REDIS: 'redis',
        VALKEY: 'valkey'
      },
      name: 'data'
    }
  };

// the TypeORM driver types that differ from the RDBType values
export const typeORMTypesByRDBType: Partial<Record<RDBType, string>> = {
  [RDBType.Aurora]: RDBType.MySQL,
  [RDBType.SQLite]: 'better-sqlite3'
};
