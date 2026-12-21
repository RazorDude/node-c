import * as path from 'node:path';
import process from 'node:process';

import {
  type DynamicModule,
  type INestApplicationContext,
  Module
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import {
  type AppConfigCommon,
  type AppConfigProfile,
  AppEnvironment,
  ConfigProviderModule,
  DataSaveOnConflict,
  LoggerModule,
  NoSQLType
} from '@node-c/core';
import {
  type EntitySchema,
  EntitySchemaColumnType,
  RedisEntityModule,
  RedisEntityRepositoryModule,
  RedisEntityRepositoryService
} from '@node-c/data-redis';

import {
  RedisSchemaVariant,
  type RedisSchemaVariantItem
} from './startWithRedisSchemaVariant.definitions.js';

const dataModuleName = 'redisSchemaVariant';
const updateDelayMs = 50;

const variants: Partial<Record<string, EntitySchema>> = {
  [RedisSchemaVariant.DateColumns]: {
    columns: {
      createdAt: {
        isCreationDate: true,
        type: EntitySchemaColumnType.TimestampTz
      },
      id: {
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.Integer
      },
      name: { type: EntitySchemaColumnType.String },
      updatedAt: {
        isUpdateDate: true,
        type: EntitySchemaColumnType.TimestampTz
      }
    },
    name: 'schemaVariantItem',
    storeKey: 'schemaVariantItems'
  },
  [RedisSchemaVariant.DoNothingOnConflict]: {
    columns: {
      id: {
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.Integer
      },
      name: { type: EntitySchemaColumnType.String }
    },
    name: 'schemaVariantItem',
    storeKey: 'schemaVariantItems'
  },
  [RedisSchemaVariant.IsArrayWithoutInnerPrimary]: {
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
    return RedisEntityRepositoryModule.register({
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
    RedisEntityModule.register({
      folderData: { DataRedisSchemaVariantItemsEntityModule },
      moduleClass: DataRedisSchemaVariantModule,
      moduleName: dataModuleName
    })
  ]
})
class AppModuleRedisSchemaVariant {}

class RedisSchemaVariantScript {
  protected readonly checks: Partial<
    Record<
      string,
      RedisSchemaVariant.DateColumns | RedisSchemaVariant.DoNothingOnConflict
    >
  > = {
    [RedisSchemaVariant.DateColumns]: RedisSchemaVariant.DateColumns,
    [RedisSchemaVariant.DoNothingOnConflict]:
      RedisSchemaVariant.DoNothingOnConflict
  };

  protected async dateColumns(app: INestApplicationContext): Promise<void> {
    const repository = app.get<
      RedisEntityRepositoryService<RedisSchemaVariantItem>
    >(RedisEntityRepositoryService);
    const saveOptions = {
      generatePrimaryKeys: false,
      onConflict: DataSaveOnConflict.Update
    };
    const givenCreationDate = '2020-01-01T00:00:00.000Z';
    const [createdItem] = await repository.save(
      { id: 1, name: 'first' },
      saveOptions
    );
    // a later update in the same millisecond would get the same date, even if the repository replaced it
    await new Promise((resolve) => setTimeout(resolve, updateDelayMs));
    const [updatedItem] = await repository.save(
      { id: 1, name: 'second' },
      saveOptions
    );
    const [itemWithGivenCreationDate] = await repository.save(
      { createdAt: givenCreationDate, id: 2, name: 'third' },
      saveOptions
    );
    const createdTime = new Date(createdItem.createdAt || '').getTime();
    const firstUpdateTime = new Date(createdItem.updatedAt || '').getTime();
    const keptCreatedTime = new Date(updatedItem.createdAt || '').getTime();
    const secondUpdateTime = new Date(updatedItem.updatedAt || '').getTime();
    process.stdout.write(
      `Created item has a creation date: ${!Number.isNaN(createdTime)}, ` +
        `update date equal to it: ${firstUpdateTime === createdTime}\n` +
        `Updated item: ${updatedItem.name}, creation date kept: ${createdTime === keptCreatedTime}, ` +
        `update date moved forward: ${secondUpdateTime > firstUpdateTime}\n` +
        `Given creation date: ${String(itemWithGivenCreationDate.createdAt)}\n`
    );
    await repository.save([{ id: 1 }, { id: 2 }], {
      delete: true,
      generatePrimaryKeys: false
    });
  }

  protected async doNothingOnConflict(
    app: INestApplicationContext
  ): Promise<void> {
    const repository = app.get(RedisEntityRepositoryService);
    const saveOptions = {
      generatePrimaryKeys: false,
      onConflict: DataSaveOnConflict.DoNothing
    };
    await repository.save({ id: 1, name: 'first' }, saveOptions);
    const [keptItem] = await repository.save(
      { id: 1, name: 'second' },
      saveOptions
    );
    process.stdout.write(`Kept item: ${JSON.stringify(keptItem)}\n`);
    await repository.save(
      { id: 1 },
      { delete: true, generatePrimaryKeys: false }
    );
  }

  async run(app: INestApplicationContext, variantName: string): Promise<void> {
    const check = this.checks[variantName];
    if (check) {
      await this[check](app);
    }
  }
}

// abortOnError: false makes Nest rethrow the startup error, so that the process exits with an error
const app = await NestFactory.createApplicationContext(
  AppModuleRedisSchemaVariant,
  { abortOnError: false, logger: false }
);
await new RedisSchemaVariantScript().run(
  app,
  process.env.REDIS_SCHEMA_VARIANT || ''
);
await app.close();
process.exit(0);
