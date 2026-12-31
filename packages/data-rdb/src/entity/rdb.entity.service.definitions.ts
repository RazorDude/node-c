import {
  DataBulkCreatePrivateOptions,
  DataCountOptions,
  DataCountPrivateOptions,
  DataCreatePrivateOptions,
  DataDeleteOptions,
  DataDeletePrivateOptions,
  DataFindOneOptions,
  DataFindOnePrivateOptions,
  DataFindOptions,
  DataFindPrivateOptions,
  DataRelationItem,
  DataUpdateOptions,
  DataUpdatePrivateOptions,
  GenericObject
} from '@node-c/core';

import { RDBEntityManager } from '../repository/rdb.repository.js';

export interface BaseOptions {
  forceTransaction?: boolean;
  transactionManager?: RDBEntityManager;
}

export type BulkCreateOptions = BaseOptions;

export type BulkCreatePrivateOptions = DataBulkCreatePrivateOptions;

export interface CountOptions
  extends Pick<BaseOptions, 'transactionManager'>, DataCountOptions {}

export type CountPrivateOptions = DataCountPrivateOptions;

export type CreateOptions = BaseOptions;

export type CreatePrivateOptions = DataCreatePrivateOptions;

export interface DeleteOptions extends BaseOptions, DataDeleteOptions {}

export type DeletePrivateOptions = DataDeletePrivateOptions;

export interface FindOneOptions extends BaseOptions, DataFindOneOptions {}

export type FindOnePrivateOptions = DataFindOnePrivateOptions;

export interface FindOptions extends BaseOptions, DataFindOptions {}

export type FindPrivateOptions = DataFindPrivateOptions;

export enum PostgresErrorCode {
  UniqueViolation = '23505'
}

export interface ProcessManyToManyColumnSettingsItem {
  sourceColumnName: string;
  targetColumnName: string;
}

export interface RDBEntityServiceManyToManyData {
  data: GenericObject;
  hasRelationData: boolean;
  relationData: Record<string, DataRelationItem<GenericObject>[]>;
}

export interface RDBEntityServiceManyToManyRelation {
  counterpartColumns: ProcessManyToManyColumnSettingsItem[];
  currentEntityColumns: ProcessManyToManyColumnSettingsItem[];
  tableName: string;
}

export interface RDBEntityServiceRelationItem {
  propertyName: string;
  type: unknown;
}

export interface UpdateOptions extends BaseOptions, DataUpdateOptions {}

export type UpdatePrivateOptions = DataUpdatePrivateOptions;
