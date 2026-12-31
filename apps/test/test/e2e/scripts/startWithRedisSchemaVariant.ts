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
  EntitySchemaColumnValidationType,
  Constants as NodeCDataRedisConstants,
  RedisEntityModule,
  RedisEntityRepositoryModule,
  RedisEntityRepositoryService,
  RedisStoreService
} from '@node-c/data-redis';

import {
  RedisSchemaVariant,
  type RedisSchemaVariantCheck,
  type RedisSchemaVariantItem
} from './startWithRedisSchemaVariant.definitions.js';

const dataModuleName = 'redisSchemaVariant';
const updateDelayMs = 50;

const basicSchema: EntitySchema = {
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
};

const variants: Partial<Record<string, EntitySchema>> = {
  [RedisSchemaVariant.AllValidationTypes]: {
    columns: {
      details: {
        type: EntitySchemaColumnType.Object,
        validationProperties: [
          { type: EntitySchemaColumnValidationType.NestedValidation }
        ]
      },
      id: {
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.Integer
      },
      name: {
        type: EntitySchemaColumnType.String,
        validationProperties: [
          {
            constraints: [Boolean],
            type: EntitySchemaColumnValidationType.ConditionalValidation
          },
          { type: EntitySchemaColumnValidationType.IsDefined },
          { type: EntitySchemaColumnValidationType.PromiseValidation },
          { type: EntitySchemaColumnValidationType.WhitelistValidation }
        ]
      }
    },
    name: 'schemaVariantItem',
    storeKey: 'schemaVariantItems'
  },
  [RedisSchemaVariant.ArrayRootValue]: {
    columns: {
      courseId: { isInnerPrimary: true, type: EntitySchemaColumnType.Integer },
      userId: {
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.Integer
      }
    },
    isArray: true,
    name: 'schemaVariantItem',
    storeKey: 'schemaVariantItems'
  },
  [RedisSchemaVariant.ConditionalValidationWithoutCondition]: {
    columns: {
      id: {
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.Integer
      },
      name: {
        type: EntitySchemaColumnType.String,
        validationProperties: [
          {
            constraints: [],
            type: EntitySchemaColumnValidationType.ConditionalValidation
          }
        ]
      }
    },
    name: 'schemaVariantItem',
    storeKey: 'schemaVariantItems'
  },
  [RedisSchemaVariant.DateColumns]: {
    columns: {
      createdAt: {
        createDate: true,
        type: EntitySchemaColumnType.TimestampTz
      },
      id: {
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.Integer
      },
      name: { type: EntitySchemaColumnType.String },
      updatedAt: {
        updateDate: true,
        type: EntitySchemaColumnType.TimestampTz
      }
    },
    name: 'schemaVariantItem',
    storeKey: 'schemaVariantItems'
  },
  [RedisSchemaVariant.DoNothingOnConflict]: basicSchema,
  [RedisSchemaVariant.HashTagOnNonPrimaryColumn]: {
    columns: {
      id: {
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.Integer
      },
      name: { isHashTag: true, type: EntitySchemaColumnType.String }
    },
    name: 'schemaVariantItem',
    storeKey: 'schemaVariantItems'
  },
  [RedisSchemaVariant.InvalidOnConflict]: basicSchema,
  [RedisSchemaVariant.InvalidTTL]: basicSchema,
  // the types can't stop a validation type that comes from JSON, like a schema loaded from a file
  [RedisSchemaVariant.InvalidValidationType]: JSON.parse(
    '{"columns":{"id":{"primary":true,"primaryOrder":0,"type":"integer"},' +
      '"name":{"type":"string","validationProperties":[{"type":"isEmail"}]}},' +
      '"name":"schemaVariantItem","storeKey":"schemaVariantItems"}'
  ),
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
  },
  [RedisSchemaVariant.PrimaryWithoutOrder]: {
    columns: {
      id: { primary: true, type: EntitySchemaColumnType.Integer },
      name: { type: EntitySchemaColumnType.String }
    },
    name: 'schemaVariantItem',
    storeKey: 'schemaVariantItems'
  },
  [RedisSchemaVariant.TwoHashTagColumns]: {
    columns: {
      courseId: {
        isHashTag: true,
        primary: true,
        primaryOrder: 1,
        type: EntitySchemaColumnType.Integer
      },
      userId: {
        isHashTag: true,
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.Integer
      }
    },
    name: 'schemaVariantItem',
    storeKey: 'schemaVariantItems'
  },
  [RedisSchemaVariant.UnrecognizedGeneratedPrimaryKeyType]: {
    columns: {
      id: {
        generated: true,
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.String
      },
      name: { type: EntitySchemaColumnType.String }
    },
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
      envName: AppEnvironment.Test,
      useEnvFile: false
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
  protected readonly checks: Partial<Record<string, RedisSchemaVariantCheck>> =
    {
      [RedisSchemaVariant.ArrayRootValue]: RedisSchemaVariant.ArrayRootValue,
      [RedisSchemaVariant.DateColumns]: RedisSchemaVariant.DateColumns,
      [RedisSchemaVariant.DoNothingOnConflict]:
        RedisSchemaVariant.DoNothingOnConflict,
      [RedisSchemaVariant.InvalidOnConflict]:
        RedisSchemaVariant.InvalidOnConflict,
      [RedisSchemaVariant.InvalidTTL]: RedisSchemaVariant.InvalidTTL,
      [RedisSchemaVariant.UnrecognizedGeneratedPrimaryKeyType]:
        RedisSchemaVariant.UnrecognizedGeneratedPrimaryKeyType
    };

  protected async arrayRootValue(app: INestApplicationContext): Promise<void> {
    const repository = app.get(RedisEntityRepositoryService);
    const store = app.get(RedisStoreService);
    const handle = `schemaVariantItems${NodeCDataRedisConstants.DEFAULT_STORE_DELIMITER}1`;
    await repository.save(
      [
        { courseId: 1, userId: 1 },
        { courseId: 2, userId: 1 }
      ],
      { generatePrimaryKeys: false }
    );
    const { items } = await repository.find({ filters: { userId: 1 } });
    process.stdout.write(`Found inner items: ${items.length}\n`);
    await store.set(handle, { courseId: 1 });
    try {
      await repository.save([{ courseId: 1, userId: 1 }], {
        delete: true,
        generatePrimaryKeys: false
      });
    } catch (err) {
      this.writeError('Delete', err);
    }
    await store.delete([handle]);
  }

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
    const secondSaveResult = await repository.save(
      { id: 1, name: 'second' },
      saveOptions
    );
    const { items: storedItems } = await repository.find({
      filters: { id: 1 }
    });
    process.stdout.write(
      `Second save result: ${JSON.stringify(secondSaveResult)}, stored items: ${JSON.stringify(storedItems)}\n`
    );
    await repository.save(
      { id: 1 },
      { delete: true, generatePrimaryKeys: false }
    );
  }

  protected async invalidOnConflict(
    app: INestApplicationContext
  ): Promise<void> {
    const repository = app.get(RedisEntityRepositoryService);
    await repository.save(
      { id: 1, name: 'first' },
      { generatePrimaryKeys: false }
    );
    try {
      await repository.save(
        { id: 1, name: 'second' },
        // the types can't stop a value that comes from JSON, like the options of a request
        { generatePrimaryKeys: false, onConflict: JSON.parse('"replace"') }
      );
    } catch (err) {
      this.writeError('Save', err);
    }
    await repository.save(
      { id: 1 },
      { delete: true, generatePrimaryKeys: false }
    );
  }

  // the store sends the TTL to the server as it is, and the server rejects one that isn't an integer
  protected async invalidTTL(app: INestApplicationContext): Promise<void> {
    const repository = app.get(RedisEntityRepositoryService);
    const invalidTTL = 1.5;
    try {
      await repository.save(
        { id: 1, name: 'first' },
        { generatePrimaryKeys: false, ttl: invalidTTL }
      );
    } catch (err) {
      this.writeError('Save', err);
    }
    try {
      await repository.transaction((transactionId) =>
        repository.save(
          { id: 2, name: 'second' },
          { generatePrimaryKeys: false, transactionId, ttl: invalidTTL }
        )
      );
    } catch (err) {
      this.writeError('Transaction', err);
    }
    try {
      await repository.save(
        { id: 3, name: 'third' },
        { generatePrimaryKeys: false, transactionId: 'missingTransaction' }
      );
    } catch (err) {
      this.writeError('Save in a missing transaction', err);
    }
    await repository.save([{ id: 1 }, { id: 2 }], {
      delete: true,
      generatePrimaryKeys: false
    });
  }

  async run(app: INestApplicationContext, variantName: string): Promise<void> {
    const check = this.checks[variantName];
    if (check) {
      await this[check](app);
    }
  }

  protected async unrecognizedGeneratedPrimaryKeyType(
    app: INestApplicationContext
  ): Promise<void> {
    const repository = app.get(RedisEntityRepositoryService);
    try {
      await repository.save({ name: 'first' }, { generatePrimaryKeys: true });
    } catch (err) {
      this.writeError('Save', err);
    }
  }

  protected writeError(operationName: string, err: unknown): void {
    process.stdout.write(
      `${operationName} error: ${err instanceof Error ? err.message : String(err)}\n`
    );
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
