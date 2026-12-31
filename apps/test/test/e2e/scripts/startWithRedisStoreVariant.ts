import * as path from 'node:path';
import process from 'node:process';

import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import {
  type AppConfigCommon,
  type AppConfigCommonDataNoSQL,
  type AppConfigProfile,
  AppEnvironment,
  ConfigProviderModule,
  LoggerModule,
  NoSQLType
} from '@node-c/core';
import { RedisEntityModule } from '@node-c/data-redis';

const dataModuleName = 'redisStoreVariant';
const storeKey = 'store-redis-store-variant';

const variants: Partial<Record<string, AppConfigCommonDataNoSQL>> = {
  clusterContinue: {
    clusterMode: true,
    failOnConnectionError: false,
    storeKey,
    type: NoSQLType.Redis
  },
  clusterFail: { clusterMode: true, storeKey, type: NoSQLType.Valkey },
  sentinelContinue: {
    failOnConnectionError: false,
    sentinelMasterName: 'master',
    sentinelMode: true,
    sentinelRole: 'slave',
    storeKey,
    type: NoSQLType.Valkey
  },
  // there's no failing sentinel variant - with failOnConnectionError: true, ioredis keeps retrying to connect to the
  // sentinels and the process doesn't react to SIGINT, so it would have to be killed and no coverage would be written
  sentinelWithPasswordContinue: {
    failOnConnectionError: false,
    sentinelMode: true,
    storeKey,
    type: NoSQLType.Redis,
    usePasswordForSentinelPassword: true
  },
  standaloneContinue: {
    failOnConnectionError: false,
    storeKey,
    type: NoSQLType.Valkey
  },
  standaloneFail: { storeKey, type: NoSQLType.Redis }
};

const variant = variants[process.env.REDIS_STORE_VARIANT || ''];
if (!variant) {
  throw new Error(
    `Unknown REDIS_STORE_VARIANT "${process.env.REDIS_STORE_VARIANT}".`
  );
}

const appConfigCommon: AppConfigCommon = {
  data: { [dataModuleName]: variant },
  domain: {},
  general: {
    projectName: 'node-c-test-app-redis-store-variant',
    projectRootPath: path.resolve(import.meta.dirname, '../../'),
    projectVersion: '1.0.0'
  }
};
const appConfigProfileEndToEndTests: AppConfigProfile = {
  general: { environment: AppEnvironment.Test }
};

@Module({})
class DataRedisStoreVariantModule {}

@Module({
  imports: [
    ConfigProviderModule.register({
      appConfigs: { appConfigCommon, appConfigProfileEndToEndTests },
      envKeysParentNames: {
        DATA: {
          children: { REDIS_STORE_VARIANT: dataModuleName },
          name: 'data'
        }
      },
      envName: AppEnvironment.Test,
      useEnvFile: false
    }),
    LoggerModule.register(),
    RedisEntityModule.register({
      folderData: {},
      moduleClass: DataRedisStoreVariantModule,
      moduleName: dataModuleName
    })
  ]
})
class AppModuleRedisStoreVariant {}

// abortOnError: false makes Nest rethrow the startup error, so that the process exits with an error
const app = await NestFactory.createApplicationContext(
  AppModuleRedisStoreVariant,
  { abortOnError: false, logger: false }
);
await app.close();
process.exit(0);
