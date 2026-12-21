import * as path from 'node:path';
import process from 'node:process';

import { type DynamicModule, Inject, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import {
  type AppConfigCommon,
  type AppConfigCommonDataClickHouse,
  type AppConfigCommonDataRDB,
  type AppConfigProfile,
  AppEnvironment,
  ConfigProviderModule,
  DataOrderByDirection,
  type GenericObject,
  LoggerModule,
  RDBType
} from '@node-c/core';
import {
  type ClickHouseDBEntitySchema,
  ClickHouseDBEntitySchemaColumnType,
  ClickHouseDBEntityService,
  ClickHouseDBModule,
  ClickHouseDBRepository,
  ClickHouseDBRepositoryModule
} from '@node-c/data-clickhouse';
import {
  Constants as RDBConstants,
  SQLQueryBuilderModule,
  SQLQueryBuilderService
} from '@node-c/data-rdb';
import {
  TypeORMDBModule,
  TypeORMDBRepositoryModule
} from '@node-c/data-typeorm';

import { EntitySchema } from 'typeorm';

import {
  DataModuleVariant,
  StartWithDataModuleVariantItem,
  StartWithDataModuleVariantLoginLog
} from './startWithDataModuleVariant.definitions.js';

const connectionName = 'variant_connection';
const dataModuleName = 'variant';

const DataModuleVariantItemEntitySchema = new EntitySchema<{ id: number }>({
  columns: { id: { primary: true, type: 'integer' } },
  name: 'dataModuleVariantItem',
  tableName: 'dataModuleVariantItems'
});
const DataModuleVariantLoginLogEntitySchema: ClickHouseDBEntitySchema<StartWithDataModuleVariantLoginLog> =
  {
    options: {
      columns: {
        datetime: {
          isCreationDate: true,
          type: ClickHouseDBEntitySchemaColumnType.DateTime
        },
        userId: { type: ClickHouseDBEntitySchemaColumnType.BigInteger }
      },
      name: 'dataModuleVariantLoginLog',
      tableName: 'dataModuleVariantLoginLogs'
    }
  };

@Module({})
class AppModuleDataModuleVariant {}

@Module({})
class DataClickHouseVariantModule {}

@Module({
  imports: [
    TypeORMDBRepositoryModule.register({
      connectionName,
      dataModuleName,
      entityClass: DataModuleVariantItemEntitySchema
    })
  ]
})
class DataModuleVariantItemsModule {}

@Injectable()
class DataModuleVariantLoginLogsService extends ClickHouseDBEntityService<StartWithDataModuleVariantLoginLog> {
  constructor(
    qb: SQLQueryBuilderService,
    @Inject(RDBConstants.RDB_ENTITY_REPOSITORY)
    repository: ClickHouseDBRepository<StartWithDataModuleVariantLoginLog>
  ) {
    super(qb, repository, DataModuleVariantLoginLogEntitySchema);
  }
}

@Module({
  imports: [
    ClickHouseDBRepositoryModule.register({
      dataModuleName,
      entitySchema: DataModuleVariantLoginLogEntitySchema
    })
  ],
  providers: [DataModuleVariantLoginLogsService],
  exports: [DataModuleVariantLoginLogsService]
})
class DataModuleVariantLoginLogsModule {}

@Module({})
class DataTypeORMVariantModule {}

class DataModuleVariantScript {
  protected readonly clickHouseConfig: AppConfigCommonDataClickHouse = {
    application: 'node-c-test-app-data-module-variant',
    failOnConnectionError: false,
    requestTimeout: 1000,
    type: RDBType.ClickHouse,
    useHostParam: true
  };
  protected readonly typeORMConfig: AppConfigCommonDataRDB = {
    connectionName,
    type: RDBType.MySQL
  };

  protected getClickHouseModule(
    folderData: GenericObject<unknown>
  ): DynamicModule {
    return ClickHouseDBModule.register({
      folderData,
      moduleClass: DataClickHouseVariantModule,
      moduleName: dataModuleName
    });
  }

  protected getTypeORMModule(
    folderData: GenericObject<unknown>
  ): DynamicModule {
    return TypeORMDBModule.register({
      connectionName,
      folderData,
      moduleClass: DataTypeORMVariantModule,
      moduleName: dataModuleName
    });
  }

  async run(variantName: string): Promise<void> {
    let variant: StartWithDataModuleVariantItem;
    if (variantName === DataModuleVariant.ClickHouseContinue) {
      variant = {
        config: this.clickHouseConfig,
        imports: [this.getClickHouseModule({})]
      };
    } else if (variantName === DataModuleVariant.ClickHouseDatetimes) {
      variant = {
        config: { type: RDBType.ClickHouse },
        imports: [
          this.getClickHouseModule({ DataModuleVariantLoginLogsModule })
        ]
      };
    } else if (variantName === DataModuleVariant.ClickHouseFail) {
      variant = {
        config: { type: RDBType.ClickHouse },
        imports: [this.getClickHouseModule({})]
      };
    } else if (variantName === DataModuleVariant.PostgresQueryBuilder) {
      variant = {
        config: { type: RDBType.PG },
        imports: [SQLQueryBuilderModule.register({ dataModuleName })]
      };
    } else if (variantName === DataModuleVariant.TypeORMContinue) {
      variant = {
        config: { ...this.typeORMConfig, failOnConnectionError: false },
        imports: [this.getTypeORMModule({})]
      };
    } else if (variantName === DataModuleVariant.TypeORMDeprecatedEntityName) {
      variant = {
        config: this.typeORMConfig,
        imports: [
          this.getTypeORMModule({
            DataModuleVariantItemEntity: DataModuleVariantItemEntitySchema,
            DataModuleVariantItemsModule
          })
        ]
      };
    } else if (variantName === DataModuleVariant.TypeORMFail) {
      variant = {
        config: this.typeORMConfig,
        imports: [this.getTypeORMModule({})]
      };
    } else {
      throw new Error(`Unknown DATA_MODULE_VARIANT "${variantName}".`);
    }
    const appConfigCommon: AppConfigCommon = {
      data: { [dataModuleName]: variant.config },
      domain: {},
      general: {
        projectName: 'node-c-test-app-data-module-variant',
        projectRootPath: path.resolve(import.meta.dirname, '../../'),
        projectVersion: '1.0.0'
      }
    };
    const appConfigProfileEndToEndTests: AppConfigProfile = {
      general: { environment: AppEnvironment.Test }
    };
    // abortOnError: false makes Nest rethrow the startup error, so that the process exits with an error
    const app = await NestFactory.createApplicationContext(
      {
        imports: [
          ConfigProviderModule.register({
            appConfigs: { appConfigCommon, appConfigProfileEndToEndTests },
            envKeysParentNames: {
              DATA: { children: { VARIANT: dataModuleName }, name: 'data' }
            },
            envName: AppEnvironment.Test
          }),
          LoggerModule.register(),
          ...variant.imports
        ],
        module: AppModuleDataModuleVariant
      },
      { abortOnError: false, logger: false }
    );
    if (variantName === DataModuleVariant.ClickHouseDatetimes) {
      const loginLogsService = app.get(DataModuleVariantLoginLogsService);
      const userId = 1;
      const createdLoginLogs = [
        await loginLogsService.create({
          datetime: '2026-03-04T05:06:07.890+02:00',
          userId
        }),
        await loginLogsService.create({
          datetime: '2026-03-04 03:06:08',
          userId
        })
      ];
      const { items: foundLoginLogs } = await loginLogsService.find({
        filters: { userId },
        findAll: true,
        orderBy: { datetime: DataOrderByDirection.Asc }
      });
      for (const loginLog of createdLoginLogs) {
        process.stdout.write(
          `Created login log datetime: ${loginLog.datetime}\n`
        );
      }
      for (const loginLog of foundLoginLogs) {
        process.stdout.write(
          `Found login log datetime: ${loginLog.datetime}\n`
        );
      }
    }
    await app.close();
  }
}

await new DataModuleVariantScript().run(process.env.DATA_MODULE_VARIANT || '');
process.exit(0);
