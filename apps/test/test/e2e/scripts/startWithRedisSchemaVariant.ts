import * as path from 'node:path';
import process from 'node:process';

import { type DynamicModule, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import {
  type AppConfigCommon,
  type AppConfigProfile,
  AppEnvironment,
  ConfigProviderModule,
  LoggerModule,
  NoSQLType
} from '@node-c/core';
import {
  type EntitySchema,
  EntitySchemaColumnType,
  RedisModule,
  RedisRepositoryModule
} from '@node-c/data-redis';

const dataModuleName = 'redisSchemaVariant';

const variants: Partial<Record<string, EntitySchema>> = {
  isArrayWithoutInnerPrimary: {
    columns: {
      courseId: { type: EntitySchemaColumnType.Integer },
      userId: {
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.Integer
      }
    },
    isArray: true,
    name: 'schemaVariantItem',
    storeKey: 'schemaVariantItems'
  }
};

const variant = variants[process.env.REDIS_SCHEMA_VARIANT || ''];
if (!variant) {
  throw new Error(
    `Unknown REDIS_SCHEMA_VARIANT "${process.env.REDIS_SCHEMA_VARIANT}".`
  );
}

const appConfigCommon: AppConfigCommon = {
  data: {
    [dataModuleName]: {
      failOnConnectionError: false,
      storeKey: 'store-redis-schema-variant',
      type: NoSQLType.Valkey
    }
  },
  domain: {},
  general: {
    projectName: 'node-c-test-app-redis-schema-variant',
    projectRootPath: path.resolve(import.meta.dirname, '../../'),
    projectVersion: '1.0.0'
  }
};
const appConfigProfileEndToEndTests: AppConfigProfile = {
  general: { environment: AppEnvironment.Test }
};

@Module({})
class DataRedisSchemaVariantItemsEntityModule {
  static register(): DynamicModule {
    return RedisRepositoryModule.register({
      dataModuleName,
      schema: variant!
    });
  }
}

@Module({})
class DataRedisSchemaVariantModule {}

@Module({
  imports: [
    ConfigProviderModule.register({
      appConfigs: { appConfigCommon, appConfigProfileEndToEndTests },
      envKeysParentNames: {
        DATA: {
          children: { REDIS_SCHEMA_VARIANT: dataModuleName },
          name: 'data'
        }
      },
      envName: AppEnvironment.Test
    }),
    LoggerModule.register(),
    RedisModule.register({
      folderData: { DataRedisSchemaVariantItemsEntityModule },
      moduleClass: DataRedisSchemaVariantModule,
      moduleName: dataModuleName
    })
  ]
})
class AppModuleRedisSchemaVariant {}

// abortOnError: false makes Nest rethrow the startup error, so that the process exits with an error
const app = await NestFactory.createApplicationContext(
  AppModuleRedisSchemaVariant,
  { abortOnError: false, logger: false }
);
await app.close();
process.exit(0);
