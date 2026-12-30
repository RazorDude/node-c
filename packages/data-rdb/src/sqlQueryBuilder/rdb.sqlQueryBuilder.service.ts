import { Inject, Injectable } from '@nestjs/common';

import {
  ApplicationError,
  ConfigProviderService,
  Constants as CoreConstants,
  DataOrderBy,
  DataOrderByDirection,
  DataSelectOperator,
  GenericObject,
  RDBType
} from '@node-c/core';

import ld from 'lodash';

import { Constants } from '../common/definitions/common.constants.js';
import {
  OrmBaseQueryBuilder,
  OrmSelectQueryBuilder
} from '../ormQueryBuilder/rdb.ormQueryBuilder.js';
import {
  RDBEntityManager,
  RDBRepository
} from '../repository/rdb.repository.js';

import {
  BuildQueryOptions,
  ColumnValueType,
  IncludeItems,
  InnerFiltersMode,
  ParseFilterItemOptions,
  ParseFilterItemResult,
  ParseFiltersOptions,
  ParseInnerFiltersOptions,
  ParsedArrayOfFilters,
  ParsedFilter
} from './rdb.sqlQueryBuilder.definitions.js';

const regExps = {
  commaSpace: new RegExp(/,\s$/u),
  dollarSign: new RegExp(/\$/u),
  dot: new RegExp(/\./u)
};

@Injectable()
export class SQLQueryBuilderService {
  allowedOperatorsUnderNot: Record<string, boolean> = {
    [DataSelectOperator.Between]: true,
    [DataSelectOperator.Contains]: true,
    [DataSelectOperator.GreaterThan]: true,
    [DataSelectOperator.GreaterThanOrEqual]: true,
    [DataSelectOperator.ILike]: true,
    [DataSelectOperator.LessThan]: true,
    [DataSelectOperator.LessThanOrEqual]: true,
    [DataSelectOperator.Like]: true
  };
  columnQuotesSymbol: string;
  comparisonSqlOperators: Partial<
    Record<string, { negated: string; operator: string }>
  > = {
    [DataSelectOperator.Equals]: { negated: '!=', operator: '=' },
    [DataSelectOperator.GreaterThan]: { negated: '<=', operator: '>' },
    [DataSelectOperator.GreaterThanOrEqual]: { negated: '<', operator: '>=' },
    [DataSelectOperator.ILike]: { negated: 'not ilike', operator: 'ilike' },
    [DataSelectOperator.LessThan]: { negated: '>=', operator: '<' },
    [DataSelectOperator.LessThanOrEqual]: { negated: '>', operator: '<=' },
    [DataSelectOperator.Like]: { negated: 'not like', operator: 'like' }
  };
  dbType: RDBType | string;
  equalsSqlOperator = { negated: '!=', operator: '=' };
  iLikeSupported: boolean;
  nestingOperatorModes: Partial<Record<string, InnerFiltersMode>> = {
    [DataSelectOperator.And]: { isGroup: true, isNot: false, isOr: false },
    [DataSelectOperator.Not]: { isGroup: false, isNot: true, isOr: false },
    [DataSelectOperator.Or]: { isGroup: true, isNot: false, isOr: true }
  };
  returningSupported: boolean;
  selectOperatorsByKey: Partial<Record<string, DataSelectOperator>> = {
    [DataSelectOperator.And]: DataSelectOperator.And,
    [DataSelectOperator.Between]: DataSelectOperator.Between,
    [DataSelectOperator.Contains]: DataSelectOperator.Contains,
    [DataSelectOperator.Equals]: DataSelectOperator.Equals,
    [DataSelectOperator.GreaterThan]: DataSelectOperator.GreaterThan,
    [DataSelectOperator.GreaterThanOrEqual]:
      DataSelectOperator.GreaterThanOrEqual,
    [DataSelectOperator.ILike]: DataSelectOperator.ILike,
    [DataSelectOperator.LessThan]: DataSelectOperator.LessThan,
    [DataSelectOperator.LessThanOrEqual]: DataSelectOperator.LessThanOrEqual,
    [DataSelectOperator.Like]: DataSelectOperator.Like,
    [DataSelectOperator.Not]: DataSelectOperator.Not,
    [DataSelectOperator.Or]: DataSelectOperator.Or
  };

  @Inject(ConfigProviderService)
  public configProvider: ConfigProviderService;
  @Inject(CoreConstants.DATA_MODULE_NAME)
  public dataModuleName: string;

  constructor(
    @Inject(Constants.SQL_BUILDER_DB_CONFIG_PATH)
    public dbConfigPath: string
  ) {}

  protected applyIncludeJoins<Entity>(
    ormQueryBuilder: OrmSelectQueryBuilder<Entity>,
    options: {
      currentEntityName: string;
      entityManager: RDBEntityManager;
      include: IncludeItems;
      withDeletedPerRelation?: GenericObject<boolean>;
    }
  ): void {
    const cqs = this.columnQuotesSymbol;
    const {
      currentEntityName,
      entityManager,
      include,
      withDeletedPerRelation
    } = options;
    for (const relationProperty in include) {
      const relationAlias = include[relationProperty];
      if (ld.get(withDeletedPerRelation || {}, relationProperty)) {
        ormQueryBuilder.leftJoinAndSelect(relationProperty, relationAlias);
        continue;
      }
      // the include keys are in the format parentAlias.relationName (e.g. course__lessons.lessonType), so the
      // relation path is the key without the root alias (e.g. lessons.lessonType)
      const relationPath = relationProperty.replace(/__/gu, '.');
      const relationDeletedColumnName = this.getDeletedAtColumnForEntity({
        currentEntityName,
        entityManager,
        entityPath: relationPath.substring(relationPath.indexOf('.') + 1)
      });
      if (relationDeletedColumnName) {
        ormQueryBuilder.leftJoinAndSelect(
          relationProperty,
          relationAlias,
          `${cqs}${relationAlias}${cqs}.${cqs}${relationDeletedColumnName}${cqs} IS NULL`
        );
        continue;
      }
      ormQueryBuilder.leftJoinAndSelect(relationProperty, relationAlias);
    }
  }

  protected applyOrderBy<Entity>(
    ormQueryBuilder: OrmSelectQueryBuilder<Entity>,
    orderBy: DataOrderBy[]
  ): void {
    let isFirst = true;
    for (const item of orderBy) {
      if (isFirst) {
        ormQueryBuilder.orderBy(item.field, item.direction);
        isFirst = false;
        continue;
      }
      ormQueryBuilder.addOrderBy(item.field, item.direction);
    }
  }

  protected applyWhere<Entity>(
    ormQueryBuilder: OrmBaseQueryBuilder<Entity>,
    where: GenericObject<ParsedFilter | undefined>
  ): void {
    let isFirst = true;
    for (const fieldName in where) {
      const whereItem = where[fieldName];
      if (!whereItem || whereItem.query.length === 0) {
        continue;
      }
      if (isFirst) {
        ormQueryBuilder.where(`(${whereItem.query})`, whereItem.params);
        isFirst = false;
        continue;
      }
      ormQueryBuilder.andWhere(`(${whereItem.query})`, whereItem.params);
    }
  }

  buildQuery<Entity>(
    ormQueryBuilder:
      | OrmBaseQueryBuilder<Entity>
      | OrmSelectQueryBuilder<Entity>,
    options: BuildQueryOptions
  ): void {
    const {
      currentEntityName,
      deletedColumnName,
      entityManager,
      where: optWhere,
      include,
      orderBy,
      select,
      throwErrorOnForbiddenInclude,
      withDeleted,
      withDeletedPerRelation
    } = options;
    const cqs = this.columnQuotesSymbol;
    const where = { ...optWhere };
    if ('withDeleted' in ormQueryBuilder) {
      if (withDeleted) {
        ormQueryBuilder.withDeleted();
      }
      if (include) {
        this.applyIncludeJoins(ormQueryBuilder, {
          currentEntityName,
          entityManager,
          include,
          withDeletedPerRelation
        });
      }
      if (select?.length) {
        ormQueryBuilder.select(
          this.parseSelect(currentEntityName, select, {
            include,
            throwErrorOnForbiddenInclude
          })
        );
      }
    } else if (withDeleted === false && deletedColumnName) {
      where[deletedColumnName] = {
        query: `${cqs}${deletedColumnName}${cqs} IS NULL`
      };
    }
    this.applyWhere(ormQueryBuilder, where);
    if (orderBy && 'orderBy' in ormQueryBuilder) {
      this.applyOrderBy(ormQueryBuilder, orderBy);
    }
  }

  // the requests send every value as a text, which not every database compares with its typed columns correctly
  protected getColumnFilterValue(
    value: unknown,
    valueType: ColumnValueType | undefined
  ): unknown {
    if (!valueType) {
      return value;
    }
    if (Array.isArray(value)) {
      const columnValues: unknown[] = [];
      for (const item of value) {
        columnValues.push(this.getColumnFilterValue(item, valueType));
      }
      return columnValues;
    }
    if (typeof value !== 'string') {
      return value;
    }
    if (valueType === ColumnValueType.Boolean) {
      return value === 'true' || value === 'false' ? value === 'true' : value;
    }
    if (valueType === ColumnValueType.Number) {
      const numberValue = Number(value);
      return value.trim() === '' || Number.isNaN(numberValue)
        ? value
        : numberValue;
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date;
  }

  protected getContainsFilter(options: {
    entityName: string;
    fieldString: string;
    isNot?: boolean;
    paramName: string;
    value: unknown;
  }): ParsedFilter {
    const { dbType } = this;
    const { entityName, fieldString, isNot, paramName, value } = options;
    if (
      dbType === RDBType.Aurora ||
      dbType === RDBType.ClickHouse ||
      dbType === RDBType.MySQL
    ) {
      return {
        params: { [paramName]: `"${String(value)}"` },
        query: `${isNot ? 'not ' : ''}JSON_CONTAINS(${fieldString}, :${paramName})`
      };
    }
    if (dbType === RDBType.PG) {
      return {
        params: { [paramName]: value },
        query: `${isNot ? 'not ' : ''}(${fieldString} ? :${paramName})`
      };
    }
    if (dbType === RDBType.SQLite) {
      throw new ApplicationError(
        `[SQLQueryBuilderService][${entityName}]: The $contains operator is not supported for SQLite.`
      );
    }
    return { params: { [paramName]: value }, query: '' };
  }

  getDeletedAtColumnForEntity(options: {
    currentEntityName: string;
    entityManager: RDBEntityManager;
    entityPath: string;
  }): string | undefined {
    const currentEntity = this.getRepositoryForEntityPath(options);
    let deletedAtColumnName: string | undefined;
    if (
      currentEntity.target !== options.currentEntityName &&
      currentEntity.metadata.deleteDateColumn
    ) {
      deletedAtColumnName =
        currentEntity.metadata.deleteDateColumn.databaseName;
    }
    return deletedAtColumnName;
  }

  protected getInnerFieldParseOptions(data: {
    fieldUniqueIteration: number;
    filtersObject: GenericObject;
    innerOperator?: DataSelectOperator;
    isGroup: boolean;
    key: string;
    options: ParseInnerFiltersOptions;
    parsedValueCount: number;
  }): { actualFieldName: string; parseOptions: ParseFiltersOptions } {
    const {
      fieldUniqueIteration,
      filtersObject,
      innerOperator,
      isGroup,
      key,
      options,
      parsedValueCount
    } = data;
    const {
      columnValueTypes,
      currentDepth,
      fieldAlias,
      fieldAliases,
      maxDepth
    } = options;
    // relation keys keep their path, so that parseFilters resolves the relation and the column alias from it
    const actualFieldName =
      isGroup && !regExps.dot.test(key) ? fieldAliases[key] || key : key;
    const fieldParameterName = `${key}_${parsedValueCount}`;
    const isFieldKey =
      typeof innerOperator === 'undefined' && !Array.isArray(filtersObject);
    const columnAlias = isFieldKey ? fieldAliases[key] || key : fieldAlias;
    // Relation keys (e.g. relatedEntity.field) are resolved by parseFilters itself, which uses the last segment
    // of the path as the column - setting an alias override here would turn the whole path into the column name.
    const isRelationKey = isFieldKey && regExps.dot.test(key);
    return {
      actualFieldName,
      parseOptions: {
        columnValueTypes,
        currentDepth: currentDepth + 1,
        fieldAliases: isRelationKey
          ? fieldAliases
          : {
              ...fieldAliases,
              [actualFieldName]: fieldParameterName
            },
        fieldUniqueIteration,
        maxDepth,
        parameterNamesToFieldAliasesMap: isRelationKey
          ? {}
          : {
              [fieldParameterName]: columnAlias
            },
        ...(innerOperator === DataSelectOperator.Not
          ? { isNot: true }
          : {
              isNot: options.isNot,
              operator: innerOperator
            })
      }
    };
  }

  protected getInnerFiltersMode(
    fieldName: string,
    filtersObject: GenericObject,
    parentIsNot: boolean | undefined,
    entityName: string
  ): InnerFiltersMode {
    if (this.selectOperatorsByKey[fieldName]) {
      const mode = this.nestingOperatorModes[fieldName];
      if (!mode) {
        throw new ApplicationError(
          `[SQLQueryBuilderService][${entityName}]: Invalid nesting under operator ${fieldName}: ` +
            'only $and, $or and $not can contain nested filters.'
        );
      }
      return mode;
    }
    // Arrays match any of their items, the same way simple arrays are treated as $in.
    // When negated, the items are joined with 'and' instead, since NOT (a OR b) is (NOT a) AND (NOT b).
    return {
      isGroup: false,
      isNot: false,
      isOr: Array.isArray(filtersObject) && !parentIsNot
    };
  }

  protected getInnerOperator(
    key: string,
    mode: InnerFiltersMode,
    parentIsNot: boolean | undefined,
    entityName: string
  ): DataSelectOperator | undefined {
    const innerOperator = this.selectOperatorsByKey[key];
    if (!innerOperator) {
      return undefined;
    }
    const { isGroup, isNot, isOr } = mode;
    if (isGroup) {
      throw new ApplicationError(
        `[SQLQueryBuilderService][${entityName}]: Invalid nested operators: ` +
          `${isOr ? '$or' : '$and'} + ${innerOperator}`
      );
    }
    if ((isNot || parentIsNot) && innerOperator === DataSelectOperator.Not) {
      throw new ApplicationError(
        `[SQLQueryBuilderService][${entityName}]: Invalid nesting of $not under $not.`
      );
    }
    if (isNot && !this.allowedOperatorsUnderNot[innerOperator]) {
      throw new ApplicationError(
        `[SQLQueryBuilderService][${entityName}]: Invalid filter ${innerOperator} under $not: ` +
          'allowed values are $like, $ilike, $between, $gt, $gte, $lt, $lte and $contains.'
      );
    }
    return innerOperator;
  }

  getRepositoryForEntityPath(options: {
    currentEntityName: string;
    entityManager: RDBEntityManager;
    entityPath: string;
  }): RDBRepository<GenericObject<unknown>> {
    const { currentEntityName, entityManager } = options;
    const entityPath = options.entityPath.split('.');
    let currentEntity = entityManager.getRepository(currentEntityName);
    for (const i in entityPath) {
      const { relations } = currentEntity.metadata;
      if (!relations) {
        break;
      }
      const entityPathItem = entityPath[i];
      const relationPathItem = relations.find(
        (relationItem) => relationItem.propertyName === entityPathItem
      );
      if (!relationPathItem) {
        break;
      }
      currentEntity = entityManager.getRepository(relationPathItem.type);
    }
    return currentEntity;
  }

  protected getValueForFilter(options: {
    entityName: string;
    fieldAlias: string;
    fieldName: string;
    fieldUniqueIteration: number;
    fieldValue: unknown;
    isNot?: boolean;
    operator?: DataSelectOperator;
  }): ParsedFilter {
    const { columnQuotesSymbol: cqs } = this;
    const {
      entityName,
      fieldAlias,
      fieldName,
      fieldUniqueIteration,
      fieldValue,
      isNot,
      operator
    } = options;
    const escapedFieldName = fieldName.replace(regExps.dollarSign, '__ds__');
    const fieldString = `${cqs}${entityName}${cqs}.${cqs}${escapedFieldName}${cqs}`;
    const paramName = `${entityName}___${fieldAlias.replace(regExps.dollarSign, '__ds__')}_${fieldUniqueIteration}`;
    if (operator === DataSelectOperator.Contains) {
      return this.getContainsFilter({
        entityName,
        fieldString,
        isNot,
        paramName,
        value: fieldValue
      });
    }
    const actualOperator =
      operator === DataSelectOperator.ILike && !this.iLikeSupported
        ? DataSelectOperator.Like
        : operator;
    const sqlOperator =
      (actualOperator && this.comparisonSqlOperators[actualOperator]) ||
      this.equalsSqlOperator;
    return {
      params: { [paramName]: fieldValue },
      query: `${fieldString} ${isNot ? sqlOperator.negated : sqlOperator.operator} :${paramName}`
    };
  }

  // the config comes through property injection, which runs after the constructor
  onModuleInit(): void {
    const { configProvider, dataModuleName, dbConfigPath } = this;
    const { type }: { type: string } = ld.get(configProvider, dbConfigPath);
    this.dbType = type;
    if (
      type === RDBType.Aurora ||
      type === RDBType.ClickHouse ||
      type === RDBType.MySQL
    ) {
      this.columnQuotesSymbol = '`';
      this.iLikeSupported = false;
      this.returningSupported = false;
    } else if (type === RDBType.PG) {
      this.columnQuotesSymbol = '"';
      this.iLikeSupported = true;
      this.returningSupported = true;
    } else if (type === RDBType.SQLite) {
      this.columnQuotesSymbol = '"';
      this.iLikeSupported = false;
      this.returningSupported = false;
    } else {
      throw new ApplicationError(
        `[SQLQueryBuilderService][${dataModuleName}]: Unsupported RDB type "${type}".`
      );
    }
  }

  protected parseArrayOfFilters(
    filtersArray: unknown,
    fieldAlias: string
  ): ParsedArrayOfFilters {
    if (!Array.isArray(filtersArray)) {
      return { isArray: false };
    }
    let hasNullValues = false;
    let isSimple = true;
    let paramsCount = 0;
    const paramsForQuery: GenericObject = {};
    let queryTemplateParamNames = '';
    for (const i in filtersArray) {
      const fieldValueItem = filtersArray[i];
      if (typeof fieldValueItem === 'undefined') {
        continue;
      }
      if (
        fieldValueItem === null ||
        typeof fieldValueItem === 'string' ||
        typeof fieldValueItem === 'number' ||
        typeof fieldValueItem === 'bigint' ||
        typeof fieldValueItem === 'symbol' ||
        typeof fieldValueItem === 'boolean' ||
        fieldValueItem instanceof Date
      ) {
        // inefficient recheck, but reasonable code quality
        if (fieldValueItem === null && !hasNullValues) {
          hasNullValues = true;
        }
        const queryParamName = `${fieldAlias}_${i}`;
        queryTemplateParamNames += `:${queryParamName}, `;
        paramsCount++;
        paramsForQuery[queryParamName] = fieldValueItem;
        continue;
      }
      isSimple = false;
      break;
    }
    return {
      hasNullValues,
      isArray: true,
      isSimple,
      paramsCount,
      paramsForQuery,
      queryTemplateParamNames
    };
  }

  protected parseFilterItem(
    options: ParseFilterItemOptions
  ): ParseFilterItemResult {
    const cqs = this.columnQuotesSymbol;
    const {
      columnValueTypes,
      currentDepth,
      entityName,
      fieldAliases,
      fieldName,
      fieldUniqueIteration,
      fieldValue: optFieldValue,
      isNot,
      maxDepth,
      operator,
      parameterNamesToFieldAliasesMap
    } = options;
    // handle relation fields
    if (fieldName.match(regExps.dot)) {
      return this.parseRelationFieldFilter(options);
    }
    const fieldAlias = fieldAliases[fieldName] || fieldName;
    const actualFieldAlias =
      parameterNamesToFieldAliasesMap[fieldAlias] || fieldAlias;
    const fieldValue = this.getColumnFilterValue(
      optFieldValue,
      columnValueTypes[actualFieldAlias]
    );
    const noFilterResult = { fieldUniqueIteration, include: {} };
    // handle a direct new value
    if (fieldValue === null) {
      // Note to self: we're using the real column here, rather than appending it to the field alias,
      // since it's a direct query without any parameters.
      return {
        ...noFilterResult,
        parsedFilter: {
          query: `${cqs}${entityName}${cqs}.${cqs}${actualFieldAlias}${cqs} is${isNot ? ' not ' : ' '}null`
        }
      };
    }
    const arrayParamNameBase = `${entityName}___${actualFieldAlias}_${fieldUniqueIteration}`;
    const arrayData = this.parseArrayOfFilters(fieldValue, arrayParamNameBase);
    if (arrayData.isArray && arrayData.isSimple && !arrayData.paramsCount) {
      return { ...noFilterResult, matchesNothing: true };
    }
    if (arrayData.isSimple) {
      return {
        fieldUniqueIteration: fieldUniqueIteration + 1,
        include: {},
        parsedFilter: this.parseSimpleArrayFilter({
          actualFieldAlias,
          arrayData,
          arrayParamNameBase,
          entityName,
          fieldName,
          isNot,
          operator
        })
      };
    }
    // Nested array and non-date object values - go through the object's values recursively and build the query.
    // The parent operator is intentionally not passed here, since it's not relevant for the child query.
    if (typeof fieldValue === 'object' && !(fieldValue instanceof Date)) {
      const itemData = this.parseInnerFilters(fieldValue as GenericObject, {
        columnValueTypes,
        currentDepth,
        entityName,
        fieldAlias: actualFieldAlias,
        fieldAliases,
        fieldName,
        fieldUniqueIteration,
        isNot,
        maxDepth
      });
      if (itemData.matchesNothing) {
        return { ...noFilterResult, matchesNothing: true };
      }
      if (
        itemData.parsedFilter.query === '' ||
        itemData.parsedFilter.query === '()'
      ) {
        return noFilterResult;
      }
      return {
        fieldUniqueIteration: itemData.fieldUniqueIteration + 1,
        include: itemData.include,
        parsedFilter: itemData.parsedFilter
      };
    }
    // Handle the rest of the allowed operators and the $not operator, where applicable.
    return {
      fieldUniqueIteration: fieldUniqueIteration + 1,
      include: {},
      parsedFilter: this.getValueForFilter({
        entityName,
        fieldAlias,
        fieldName: actualFieldAlias,
        fieldUniqueIteration,
        fieldValue,
        isNot,
        operator
      })
    };
  }

  /**
   * This method is a tid bit complex, so it requires a proper explanation.
   *
   * The idea is that you can pass a deeply nested filters object (example below) and receive back two objects:
   *
   * - a 'where' object containg the where clause partials and their paramters, ready to be fed to the query builder, and
   *
   * - an 'include' object, containing the relations that need to be joined for the parsed where clause partials, provided there are any.
   *
   * This effectively enables search by deeply nested fields, for example relatedEntity.deepRelatedEntity.deeperRelatedEntity.field = 'test'.
   *
   * It also allows for two-tiered nested combinations of filters with $not. Specifically, the allowed ones are:
   *
   * - $not -> $like/$ilike
   *
   * - $not -> $between
   *
   * - $not -> $gt/$gte/$lt/$lte
   *
   * - $not -> $contains
   *
   * - $not -> [] directly, where the array contains atomic values and is treated as the $in operator.
   *
   * For further low-level details on how it started, I had to work around these TypeOrm issues: https://github.com/typeorm/typeorm/issues/2707, https://github.com/typeorm/typeorm/issues/3890
   *
   * Note: The $contains operator checks whether a JSON column contains a given string value.
   *
   * Example object:
   *
   * {
   *   field0: null,
   *
   *   field1: { $not: null },
   *
   *   field2: { $and: [{ $not: [ 1, new Date(), 2, 3, true, 'test' ] }, { $not: null }] },
   *
   *   field3: [ 1, 2, 3 ],
   *
   *   field4: 10,
   *
   *   field5: 'test',
   *
   *   field6: false,
   *
   *   field7: new Date(),
   *
   *   field8: [ 1, new Date(), 2, 3, true, 'test' ],
   *
   *   field9: { $like: '%test%' },
   *
   *   entityName.innerEntityName.field10: { $between: [ 10, 20 ] },
   *
   *   entityName.innerEntityName.field11: { $not: { $between: [ 10, 20 ] } },
   *
   *   field12: { $or: [ { $not: null }, 20, [ false, { $ilike: '%test' } ] ] },
   *
   *   field13: { $not: { $like: '%test%' } },
   *
   *   field14: { $contains: 'test' },
   *
   *   field15: { $not: { $contains: 'test' } },
   *
   *   field16: undefined,
   *
   *   $and: { ...all-of-the-above },
   *
   *   $or: { ...all-of-the-above }
   *
   * }
   */
  parseFilters(
    entityName: string,
    filters: GenericObject,
    options: ParseFiltersOptions = {}
  ): {
    fieldUniqueIteration: number;
    include: IncludeItems;
    matchesNothing: boolean;
    where: { [fieldName: string]: ParsedFilter | undefined };
  } {
    const {
      columnValueTypes = {},
      currentDepth = 0,
      isNot,
      maxDepth = 10,
      operator
    } = options;
    const fieldAliases = options.fieldAliases || {};
    const parameterNamesToFieldAliasesMap =
      options.parameterNamesToFieldAliasesMap || {};
    const where: { [fieldName: string]: ParsedFilter | undefined } = {};
    let fieldUniqueIteration = Number(options.fieldUniqueIteration ?? -1);
    let include: IncludeItems = {};
    let matchesNothing = false;
    if (currentDepth > maxDepth) {
      throw new ApplicationError(
        `[SQLQueryBuilderService][${entityName}]: Max depth of ${maxDepth} exceeded.`
      );
    }
    for (const fieldName in filters) {
      const fieldValue = filters[fieldName];
      // skip undefined filter values
      if (typeof fieldValue === 'undefined') {
        continue;
      }
      const itemData = this.parseFilterItem({
        columnValueTypes,
        currentDepth,
        entityName,
        fieldAliases,
        fieldName,
        fieldUniqueIteration: fieldUniqueIteration + 1,
        fieldValue,
        isNot,
        maxDepth,
        operator,
        parameterNamesToFieldAliasesMap
      });
      if (itemData.matchesNothing) {
        matchesNothing = true;
      }
      if (itemData.parsedFilter) {
        where[fieldName] = itemData.parsedFilter;
      }
      include = { ...include, ...itemData.include };
      fieldUniqueIteration = itemData.fieldUniqueIteration;
    }
    return { fieldUniqueIteration, include, matchesNothing, where };
  }

  protected parseInnerFilters(
    filtersObject: GenericObject,
    options: ParseInnerFiltersOptions
  ): {
    fieldUniqueIteration: number;
    include: IncludeItems;
    matchesNothing: boolean;
    parsedFilter: ParsedFilter;
  } {
    const { entityName, fieldName } = options;
    const mode = this.getInnerFiltersMode(
      fieldName,
      filtersObject,
      options.isNot,
      entityName
    );
    const parsedFilterItem = { params: {}, query: '' };
    let fieldUniqueIteration = Number(options.fieldUniqueIteration);
    let itemsThatMatchNothingCount = 0;
    let parsedValueCount = 0;
    let include = {};
    for (const key in filtersObject) {
      const { actualFieldName, parseOptions } = this.getInnerFieldParseOptions({
        fieldUniqueIteration,
        filtersObject,
        innerOperator: this.getInnerOperator(
          key,
          mode,
          options.isNot,
          entityName
        ),
        isGroup: mode.isGroup,
        key,
        options,
        parsedValueCount
      });
      const itemData = this.parseFilters(
        entityName,
        { [actualFieldName]: filtersObject[key] },
        parseOptions
      );
      if (itemData.matchesNothing) {
        itemsThatMatchNothingCount++;
        continue;
      }
      const fieldWhereData = itemData.where[actualFieldName];
      if (!fieldWhereData) {
        continue;
      }
      const innerQuery = fieldWhereData.query;
      parsedFilterItem.params = {
        ...parsedFilterItem.params,
        ...fieldWhereData.params
      };
      if (parsedValueCount > 0) {
        parsedFilterItem.query += mode.isOr ? ' or ' : ' and ';
      }
      parsedFilterItem.query += `(${innerQuery})`;
      include = { ...include, ...itemData.include };
      fieldUniqueIteration = itemData.fieldUniqueIteration + 1;
      parsedValueCount++;
    }
    return {
      fieldUniqueIteration,
      include,
      matchesNothing: mode.isOr
        ? itemsThatMatchNothingCount > 0 && parsedValueCount === 0
        : itemsThatMatchNothingCount > 0,
      parsedFilter: parsedFilterItem
    };
  }

  parseOrderBy(
    entityName: string,
    orderByData: GenericObject<DataOrderByDirection>
  ): { include: IncludeItems; orderBy: DataOrderBy[] } {
    const orderBy: DataOrderBy[] = [];
    let include: IncludeItems = {};
    for (const fieldName in orderByData) {
      const direction =
        orderByData[fieldName].toLowerCase() === 'desc'
          ? DataOrderByDirection.Desc
          : DataOrderByDirection.Asc;
      const item: DataOrderBy = {
        field: `${entityName}.${fieldName}`,
        direction
      };
      // handle relation fields
      if (fieldName.match(regExps.dot)) {
        const fieldData = fieldName.split('.');
        const finalItemIndex = fieldData.length - 1;
        let entityAlias = `${entityName}`;
        let previousEntityAlias = `${entityName}`;
        for (let i = 0; i < finalItemIndex; i++) {
          const currentEntityName = fieldData[i];
          entityAlias += `__${currentEntityName}`;
          include[`${previousEntityAlias}.${currentEntityName}`] = entityAlias;
          previousEntityAlias = `${entityAlias}`;
        }
        include = { ...include };
        item.field = `${previousEntityAlias}.${fieldData[finalItemIndex]}`;
      }
      orderBy.push(item);
    }
    return {
      include,
      orderBy
    };
  }

  protected parseRelationFieldFilter(
    options: ParseFilterItemOptions
  ): ParseFilterItemResult {
    const {
      currentDepth,
      entityName,
      fieldAliases,
      fieldName,
      fieldUniqueIteration,
      fieldValue,
      maxDepth,
      operator,
      parameterNamesToFieldAliasesMap
    } = options;
    const fieldData = fieldName.split('.');
    const finalItemIndex = fieldData.length - 1;
    const actualFieldName = fieldData[finalItemIndex];
    const include: IncludeItems = {};
    let entityAlias = `${entityName}`;
    let previousEntityAlias = `${entityName}`;
    for (let i = 0; i < finalItemIndex; i++) {
      const currentEntityName = fieldData[i];
      entityAlias += `__${currentEntityName}`;
      include[`${previousEntityAlias}.${currentEntityName}`] = entityAlias;
      previousEntityAlias = `${entityAlias}`;
    }
    const fieldAlias = fieldAliases[fieldName] || actualFieldName;
    const actualFieldAlias =
      parameterNamesToFieldAliasesMap[fieldAlias] || fieldAlias;
    const itemData = this.parseFilters(
      entityAlias,
      { [actualFieldName]: fieldValue },
      {
        currentDepth,
        fieldAliases: {
          [actualFieldName]: actualFieldAlias
        },
        fieldUniqueIteration,
        maxDepth,
        operator
      }
    );
    return {
      fieldUniqueIteration: itemData.fieldUniqueIteration + 1,
      include: { ...include, ...itemData.include },
      matchesNothing: itemData.matchesNothing,
      parsedFilter: itemData.where[actualFieldName]
    };
  }

  parseRelations(
    entityName: string,
    data: {
      currentInclude?: IncludeItems;
      newIncludeItems?: IncludeItems;
      unparsedInclude?: string[];
    },
    options: {
      allowedInclude: string[];
      throwErrorOnForbiddenInclude?: boolean;
    }
  ): IncludeItems {
    const { allowedInclude, throwErrorOnForbiddenInclude } = options;
    const { currentInclude, newIncludeItems, unparsedInclude } = data;
    const allowedIncludeMap: GenericObject<boolean> = {};
    const resultInclude: IncludeItems = { ...currentInclude };
    allowedInclude.forEach((allowedIncludeItem) => {
      let currentParent = '';
      allowedIncludeItem.split('.').forEach((innerItem) => {
        currentParent += `${currentParent.length > 0 ? '.' : ''}${innerItem}`;
        if (!allowedIncludeMap[currentParent]) {
          allowedIncludeMap[currentParent] = true;
        }
      });
    });
    if (newIncludeItems) {
      for (const includeItemPath in newIncludeItems) {
        const includeItemAlias = newIncludeItems[includeItemPath];
        if (
          !allowedIncludeMap[
            includeItemPath.replace(/__/gu, '.').replace(`${entityName}.`, '')
          ]
        ) {
          if (throwErrorOnForbiddenInclude) {
            throw new ApplicationError(
              `[SQLQueryBuilder][${entityName}]: Forbidden include item ${includeItemPath} (${includeItemAlias}).`
            );
          }
          continue;
        }
        resultInclude[includeItemPath] = includeItemAlias;
      }
    }
    if (unparsedInclude) {
      unparsedInclude.forEach((includeItem) => {
        if (!allowedIncludeMap[includeItem]) {
          if (throwErrorOnForbiddenInclude) {
            throw new ApplicationError(
              `[SQLQueryBuilder][${entityName}]: Forbidden include item ${includeItem}.`
            );
          }
          return;
        }
        const includeData = includeItem.split('.');
        let entityAlias = `${entityName}`;
        let previousEntityAlias = `${entityName}`;
        includeData.forEach((currentEntityName) => {
          entityAlias += `__${currentEntityName}`;
          resultInclude[`${previousEntityAlias}.${currentEntityName}`] =
            entityAlias;
          previousEntityAlias = `${entityAlias}`;
        });
      });
    }
    return resultInclude;
  }

  parseSelect(
    entityName: string,
    selectFields: string[],
    options?: {
      include?: IncludeItems;
      throwErrorOnForbiddenInclude?: boolean;
    }
  ): string[] {
    const { include, throwErrorOnForbiddenInclude } = options || {};
    const actualInclude = include || {};
    const parsedSelect: string[] = [];
    selectFields.forEach((item) => {
      const itemData = item.split('.');
      if (itemData.length === 1) {
        parsedSelect.push(`${entityName}.${item}`);
        return;
      }
      const fieldName = itemData.pop();
      // the include keys are in the format parentAlias.relationName - e.g. course.lessons, course__lessons.lessonType
      const relationName = itemData.pop();
      let parentAlias = entityName;
      for (const i in itemData) {
        parentAlias += `__${itemData[i]}`;
      }
      const includeItemPath = `${parentAlias}.${relationName}`;
      const includeItemAlias = actualInclude[includeItemPath];
      if (!includeItemAlias) {
        if (throwErrorOnForbiddenInclude) {
          throw new ApplicationError(
            `[SQLQueryBuilder][${entityName}]: Forbidden include item ${includeItemPath}.`
          );
        }
        return;
      }
      parsedSelect.push(`${includeItemAlias}.${fieldName}`);
    });
    return parsedSelect;
  }

  protected parseSimpleArrayFilter(options: {
    actualFieldAlias: string;
    arrayData: ParsedArrayOfFilters;
    arrayParamNameBase: string;
    entityName: string;
    fieldName: string;
    isNot?: boolean;
    operator?: DataSelectOperator;
  }): ParsedFilter {
    const cqs = this.columnQuotesSymbol;
    const {
      actualFieldAlias,
      arrayData,
      arrayParamNameBase,
      entityName,
      fieldName,
      isNot,
      operator
    } = options;
    if (arrayData.hasNullValues) {
      throw new ApplicationError(
        `[SQLQueryBuilderService][${entityName}]: Invalid simple array filter on field ${fieldName} ` +
          ` (alias: ${actualFieldAlias}) - cannot contain null values.`
      );
    }
    // If all values are primitive types and/or dates, then use 'between' (if provided) or 'in'.
    // This is also combined with the potential $not operator, passed from the parent iteration.
    if (operator === DataSelectOperator.Between) {
      if (arrayData.paramsCount !== 2) {
        throw new ApplicationError(
          `[SQLQueryBuilderService][${entityName}]: Invalid params count ${arrayData.paramsCount} for ` +
            `$between filter on field ${fieldName} (alias: ${actualFieldAlias}).`
        );
      }
      return {
        params: arrayData.paramsForQuery,
        query:
          `${cqs}${entityName}${cqs}.${cqs}${actualFieldAlias}${cqs}${isNot ? ' not ' : ' '}` +
          `between :${arrayParamNameBase}_0 and :${arrayParamNameBase}_1`
      };
    }
    // $or with a simple array is the same as $in
    if (operator && operator !== DataSelectOperator.Or) {
      throw new ApplicationError(
        `[SQLQueryBuilderService][${entityName}]: Invalid operator ${operator} filter on field ${fieldName} ` +
          `(alias: ${actualFieldAlias}) - ${isNot ? '$not ' : ''}$in operator already active.`
      );
    }
    return {
      params: arrayData.paramsForQuery,
      query:
        `${cqs}${entityName}${cqs}.${cqs}${actualFieldAlias}${cqs}${isNot ? ' not ' : ' '}` +
        `in (${(arrayData.queryTemplateParamNames || '').replace(regExps.commaSpace, '')})`
    };
  }
}
