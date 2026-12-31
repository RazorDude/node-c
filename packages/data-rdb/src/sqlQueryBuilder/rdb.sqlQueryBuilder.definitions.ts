import { DataOrderBy, DataSelectOperator, GenericObject } from '@node-c/core';

import { RDBEntityManager } from '../repository/rdb.repository.js';

export interface BuildQueryOptions {
  currentEntityName: string;
  deletedColumnName?: string;
  entityManager: RDBEntityManager;
  include: IncludeItems;
  orderBy?: DataOrderBy[];
  select?: string[];
  where?: GenericObject<ParsedFilter | undefined>;
  withDeleted?: boolean;
  withDeletedPerRelation?: GenericObject;
}

export enum ColumnValueType {
  Boolean = 'boolean',
  Date = 'date',
  Number = 'number'
}

export interface IncludeItems {
  [relationProperty: string]: string;
}

export interface InnerFiltersMode {
  isGroup: boolean;
  isNot: boolean;
  isOr: boolean;
}

export type ParsedArrayOfFilters =
  | {
      hasNullValues: boolean;
      isArray: true;
      isSimple: boolean;
      paramsCount: number;
      paramsForQuery: GenericObject;
      queryTemplateParamNames: string;
    }
  | {
      isArray: false;
    };

export interface ParsedFilter {
  params?: GenericObject<unknown>;
  query: string;
}

export interface ParseFilterItemOptions {
  columnValueTypes: Record<string, ColumnValueType | undefined>;
  currentDepth: number;
  entityName: string;
  fieldAliases: GenericObject<string>;
  fieldName: string;
  fieldUniqueIteration: number;
  fieldValue: unknown;
  isNot?: boolean;
  maxDepth: number;
  operator?: DataSelectOperator;
  parameterNamesToFieldAliasesMap: GenericObject<string>;
}

export interface ParseFilterItemResult {
  fieldUniqueIteration: number;
  include: IncludeItems;
  matchesNothing?: boolean;
  parsedFilter?: ParsedFilter;
}

export interface ParseFiltersOptions {
  columnValueTypes?: Record<string, ColumnValueType | undefined>;
  currentDepth?: number;
  fieldAliases?: GenericObject<string>;
  fieldUniqueIteration?: number;
  isNot?: boolean;
  maxDepth?: number;
  operator?: DataSelectOperator;
  parameterNamesToFieldAliasesMap?: GenericObject<string>;
}

export interface ParseInnerFiltersOptions {
  columnValueTypes: Record<string, ColumnValueType | undefined>;
  currentDepth: number;
  entityName: string;
  fieldAlias: string;
  fieldAliases: GenericObject<string>;
  fieldName: string;
  fieldUniqueIteration: number;
  isNot?: boolean;
  maxDepth: number;
}

export interface SQLQueryBuilderModuleOptions {
  dataModuleName: string;
}
