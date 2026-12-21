import { type ModuleMetadata } from '@nestjs/common';

import {
  type AppConfigCommonDataClickHouse,
  type AppConfigCommonDataRDB,
  type GenericObject
} from '@node-c/core';

export enum DataModuleVariant {
  ClickHouseContinue = 'clickHouseContinue',
  ClickHouseDatetimes = 'clickHouseDatetimes',
  ClickHouseFail = 'clickHouseFail',
  PostgresQueryBuilder = 'postgresQueryBuilder',
  TypeORMContinue = 'typeORMContinue',
  TypeORMDeprecatedEntityName = 'typeORMDeprecatedEntityName',
  TypeORMFail = 'typeORMFail'
}

export interface StartWithDataModuleVariantItem {
  config: AppConfigCommonDataClickHouse | AppConfigCommonDataRDB;
  imports: NonNullable<ModuleMetadata['imports']>;
}

export interface StartWithDataModuleVariantLoginLog extends GenericObject {
  datetime: string;
  userId: number;
}
