import * as path from 'node:path';
import process from 'node:process';

import { Module, type ModuleMetadata } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import {
  type AppConfigCommon,
  type AppConfigCommonDataClickHouse,
  type AppConfigCommonDataRDB,
  type AppConfigProfile,
  AppEnvironment,
  ConfigProviderModule,
  LoggerModule,
  RDBType
} from '@node-c/core';
import { ClickHouseDBModule } from '@node-c/data-clickhouse';
import { SQLQueryBuilderModule } from '@node-c/data-rdb';
import { TypeORMDBModule } from '@node-c/data-typeorm';

import { StartWithDataModuleVariantItem } from './startWithDataModuleVariant.definitions.js';

const connectionName = 'variant_connection';
const dataModuleName = 'variant';

@Module({})
class DataClickHouseVariantModule {}

@Module({})
class DataTypeORMVariantModule {}

const clickHouseImports: ModuleMetadata['imports'] = [
  ClickHouseDBModule.register({
    folderData: {},
    moduleClass: DataClickHouseVariantModule,
    moduleName: dataModuleName
  })
];

const clickHouseConfig: AppConfigCommonDataClickHouse = {
  application: 'node-c-test-app-data-module-variant',
  failOnConnectionError: false,
  requestTimeout: 1000,
  type: RDBType.ClickHouse,
  useHostParam: true
};
const typeORMConfig: AppConfigCommonDataRDB = {
  connectionName,
  type: RDBType.MySQL
};
const variants: Partial<Record<string, StartWithDataModuleVariantItem>> = {
  clickHouseContinue: { config: clickHouseConfig, imports: clickHouseImports },
  clickHouseFail: {
    config: { type: RDBType.ClickHouse },
    imports: clickHouseImports
  },
  postgresQueryBuilder: {
    config: { type: RDBType.PG },
    imports: [SQLQueryBuilderModule.register({ dataModuleName })]
  },
  typeORMContinue: {
    config: { ...typeORMConfig, failOnConnectionError: false },
    imports: [
      TypeORMDBModule.register({
        connectionName,
        folderData: {},
        moduleClass: DataTypeORMVariantModule,
        moduleName: dataModuleName
      })
    ]
  },
  typeORMFail: {
    config: typeORMConfig,
    imports: [
      TypeORMDBModule.register({
        connectionName,
        folderData: {},
        moduleClass: DataTypeORMVariantModule,
        moduleName: dataModuleName
      })
    ]
  }
};

const variant = variants[process.env.DATA_MODULE_VARIANT || ''];
if (!variant) {
  throw new Error(
    `Unknown DATA_MODULE_VARIANT "${process.env.DATA_MODULE_VARIANT}".`
  );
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
const imports: ModuleMetadata['imports'] = [
  ConfigProviderModule.register({
    appConfigs: { appConfigCommon, appConfigProfileEndToEndTests },
    envKeysParentNames: {
      DATA: { children: { VARIANT: dataModuleName }, name: 'data' }
    },
    envName: AppEnvironment.Test
  }),
  LoggerModule.register(),
  ...variant.imports
];

@Module({ imports })
class AppModuleDataModuleVariant {}

// abortOnError: false makes Nest rethrow the startup error, so that the process exits with an error
const app = await NestFactory.createApplicationContext(
  AppModuleDataModuleVariant,
  { abortOnError: false, logger: false }
);
await app.close();
process.exit(0);
