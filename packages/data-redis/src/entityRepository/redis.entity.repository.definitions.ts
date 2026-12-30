import { DataSaveOnConflict, type GenericObject } from '@node-c/core';

import type { ValidationSchema } from 'class-validator';

export interface EntityRepositoryFindContext {
  filters?: GenericObject<unknown>;
  hasNonPrimaryKeyFilters: boolean;
  individualSearchEnabled: boolean;
  primaryKeyFiltersCount: number;
  primaryKeyFiltersToForceCheck: GenericObject<boolean>;
  storeEntityKeys: string[];
  withValues: boolean;
}

export interface EntityRepositoryFindOptions {
  filters?: GenericObject<unknown>;
  findAll?: boolean;
  individualSearch?: boolean;
  page?: number;
  perPage?: number;
  withValues?: boolean;
}

export interface EntityRepositoryFindPrivateOptions {
  requirePrimaryKeys?: boolean;
}

export interface EntitySchema {
  columns: {
    [columnName: string]: {
      createDate?: boolean;
      generated?: boolean;
      // the Redis Cluster hash slot of the item keys comes from this primary key value alone
      isHashTag?: boolean;
      // this only works with arrays
      isInnerPrimary?: boolean;
      primary?: boolean;
      primaryOrder?: number;
      type?: EntitySchemaColumnType;
      updateDate?: boolean;
      validationProperties?: EntitySchemaColumnValidationProperty[];
    };
  };
  isArray?: boolean;
  name: string;
  nestedObjectContainerPath?: string;
  paranoid?: boolean;
  storeKey: string;
}

export enum EntitySchemaColumnType {
  Array = 'array',
  Boolean = 'boolean',
  Integer = 'integer',
  Object = 'object',
  String = 'string',
  TimestampTz = 'timestampTz',
  UUIDV4 = 'uuidv4',
  UUIDV7 = 'uuidv7'
}

export type EntitySchemaColumnValidationProperty = Omit<
  ValidationSchema['properties'][string][number],
  'type'
> & { type: EntitySchemaColumnValidationType };

// the types of a class-validator validation schema that class-validator runs
export enum EntitySchemaColumnValidationType {
  // the condition function is the first constraint
  ConditionalValidation = 'conditionalValidation',
  IsDefined = 'isDefined',
  NestedValidation = 'nestedValidation',
  PromiseValidation = 'promiseValidation',
  WhitelistValidation = 'whitelistValidation'
}

export interface FilterItemOptions {
  keysToCheck?: GenericObject<boolean>;
  keysToSkip?: GenericObject<boolean>;
  skippableKeysToForceCheck?: GenericObject<boolean>;
}

export interface GetValuesFromResultsOptions {
  filters?: GenericObject<unknown>;
  hasNonPrimaryKeyFilters?: boolean;
  primaryKeyFiltersToForceCheck?: GenericObject<boolean>;
}

export interface PrepareOptions {
  checkConflicts: boolean;
  generatePrimaryKeys: boolean;
  onConflict?: DataSaveOnConflict;
  transactionId?: string;
  validate?: boolean;
}

export interface RedisEntityRepositoryModuleOptions {
  dataModuleName: string;
  schema: EntitySchema;
}

export interface ResolveConflictData {
  conflictDescription: string;
  item: unknown;
  storedItem: GenericObject;
}

export interface ResolveConflictResult {
  changed: boolean;
  item: GenericObject;
}

export interface SaveOptions {
  delete?: boolean;
  generatePrimaryKeys: boolean;
  onConflict?: DataSaveOnConflict;
  transactionId?: string;
  ttl?: number;
  validate?: boolean;
}
