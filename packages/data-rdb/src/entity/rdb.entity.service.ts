import { HttpStatus } from '@nestjs/common';

import {
  AppConfigCommonDataRDB,
  ApplicationError,
  ConfigProviderService,
  DataDefaultData,
  DataDeleteResult,
  DataEntityService,
  DataFindResults,
  DataOrderBy,
  DataRelationItem,
  DataSelectOperator,
  DataUpdateResult,
  GenericObject,
  LoggerService,
  ProcessObjectAllowedFieldsType
} from '@node-c/core';

import { Constants } from '../common/definitions/common.constants.js';
import { OrmUpdateQueryBuilder } from '../ormQueryBuilder/rdb.ormQueryBuilder.js';
import {
  RDBEntityManager,
  RDBRepository
} from '../repository/rdb.repository.js';
import {
  IncludeItems,
  ParsedFilter
} from '../sqlQueryBuilder/rdb.sqlQueryBuilder.definitions.js';
import { SQLQueryBuilderService } from '../sqlQueryBuilder/rdb.sqlQueryBuilder.service.js';

import { RDBEntitySchema } from './rdb.entity.schema.js';
import {
  BulkCreateOptions,
  BulkCreatePrivateOptions,
  CountOptions,
  CountPrivateOptions,
  CreateOptions,
  CreatePrivateOptions,
  DeleteOptions,
  DeletePrivateOptions,
  FindOneOptions,
  FindOnePrivateOptions,
  FindOptions,
  FindPrivateOptions,
  PostgresErrorCode,
  ProcessManyToManyColumnSettingsItem,
  // ProcessRelationsDataOptions,
  RDBEntityServiceRelationItem,
  UpdateOptions,
  UpdatePrivateOptions
} from './rdb.entity.service.definitions.js';

// TODO: support for the "select" options in find and findOne (a.k.a. which fields to return)
// TODO: enforce the above to be always set to the primary key for the count method
// TODO: support update of multiple items in the update method
// TODO: automatic processManyToMany
// TODO: bulkUpdate and bulkUpsert methods
export class RDBEntityService<
  Entity extends GenericObject<unknown>,
  Data extends DataDefaultData<Entity> = DataDefaultData<Entity>
> extends DataEntityService<Entity> {
  protected columnAliases: Record<string, string>;
  protected columNames: string[];
  protected deletedColumnName?: string;
  protected fieldAliases: Record<string, string>;
  protected primaryKeys: string[];

  static handledErrorCodes = new Set([
    'ER_DUP_ENTRY',
    'ER_NO_DEFAULT_FOR_FIELD',
    'ER_NO_REFERENCED_ROW',
    'ER_NO_REFERENCED_ROW_2',
    'SQLITE_CONSTRAINT',
    // better-sqlite3 reports the extended result codes
    'SQLITE_CONSTRAINT_CHECK',
    'SQLITE_CONSTRAINT_FOREIGNKEY',
    'SQLITE_CONSTRAINT_NOTNULL',
    'SQLITE_CONSTRAINT_PRIMARYKEY',
    'SQLITE_CONSTRAINT_UNIQUE',
    PostgresErrorCode.UniqueViolation
  ]);

  // oxlint-disable-next-line eslint/max-params -- DI in constructor.
  constructor(
    protected configProvider: ConfigProviderService,
    protected logger: LoggerService,
    protected qb: SQLQueryBuilderService,
    protected repository: RDBRepository<Entity>,
    protected schema: RDBEntitySchema
  ) {
    super(configProvider, qb.dataModuleName, logger, schema.options.name);
    const { columns, relations } = schema.options;
    const {
      relationColumnAliasesDepth = Constants.DEFAULT_RELATION_COLUMN_ALIASES_DEPTH
    } = configProvider.config.data[qb.dataModuleName] as AppConfigCommonDataRDB;
    const primaryKeys: string[] = [];
    let deletedColumnName: string | undefined;
    this.columnAliases = {};
    this.columNames = [];
    for (const columnName in columns) {
      const { deleteDate, name, primary } = columns[columnName] || {};
      this.columNames.push(columnName);
      if (!deletedColumnName && deleteDate) {
        deletedColumnName = columnName;
      }
      if (name) {
        this.columnAliases[columnName] = name;
      }
      if (primary) {
        primaryKeys.push(columnName);
      }
    }
    this.deletedColumnName = deletedColumnName;
    this.primaryKeys = primaryKeys;
    if (relations) {
      const relationsArray: RDBEntityServiceRelationItem[] = [];
      for (const relationName in relations) {
        const relationsItem = relations[relationName];
        if (!relationsItem) {
          continue;
        }
        relationsArray.push({
          propertyName: relationName,
          type: relationsItem.target
        });
      }
      if (relationsArray.length > 0) {
        this.fieldAliases = {
          ...this.columnAliases,
          ...this.getRelationColumnAliases(
            relationsArray,
            '',
            1,
            relationColumnAliasesDepth
          )
        };
      }
    }
  }

  protected buildPrimaryKeyWhereClause(data: Entity[]): {
    field: string;
    value: ParsedFilter;
  } {
    const { primaryKeys, qb, repository } = this;
    const { columnQuotesSymbol: cqs } = qb;
    const tableName = repository.metadata.tableName;
    if (primaryKeys.length === 1) {
      const [primaryKey] = primaryKeys;
      return {
        field: primaryKey,
        value: {
          params: {
            [primaryKey]: data.map((item) => item[primaryKey as keyof Entity])
          },
          query: `${cqs}${tableName}${cqs}.${cqs}${primaryKey}${cqs} in (:...${primaryKey})`
        }
      };
    }
    const params: GenericObject<unknown> = {};
    const query: string[] = [];
    data.forEach((item, itemIndex) => {
      const innerQuery: string[] = [];
      primaryKeys.forEach((fieldName) => {
        const primaryKeyName = `${fieldName}${itemIndex}`;
        params[primaryKeyName] = item[fieldName as keyof Entity];
        innerQuery.push(
          `${cqs}${tableName}${cqs}.${cqs}${fieldName}${cqs} = :${primaryKeyName}`
        );
      });
      query.push(`(${innerQuery.join(' and ')})`);
    });
    return {
      field: DataSelectOperator.Or,
      value: { params, query: `(${query.join(' or ')})` }
    };
  }

  async bulkCreate(
    data: Data['BulkCreate'],
    options?: BulkCreateOptions,
    privateOptions?: BulkCreatePrivateOptions
  ): Promise<Entity[]> {
    const actualOptions = options || {};
    const actualPrivateOptions = privateOptions || {};
    const { forceTransaction, transactionManager } = actualOptions;
    const { processInputAllowedFieldsEnabled } = actualPrivateOptions;
    if (!transactionManager && forceTransaction) {
      return this.repository.manager.transaction((tm) => {
        return this.bulkCreate(
          data,
          { ...actualOptions, transactionManager: tm },
          actualPrivateOptions
        );
      }) as Promise<Entity[]>;
    }
    return await this.save(
      Array.isArray(data) ? data : [data],
      transactionManager,
      {
        processObjectAllowedFieldsEnabled: processInputAllowedFieldsEnabled
      }
    );
  }

  async count(
    options: CountOptions,
    privateOptions?: CountPrivateOptions
  ): Promise<number | undefined> {
    const {
      filters,
      forceTransaction,
      include: optInclude,
      transactionManager
    } = options;
    const actualPrivateOptions = privateOptions || {};
    if (!transactionManager && forceTransaction) {
      return this.repository.manager.transaction((tm) => {
        return this.count(
          { ...options, transactionManager: tm },
          actualPrivateOptions
        );
      }) as Promise<number>;
    }
    const {
      allowCountWithoutFilters,
      processFiltersAllowedFieldsEnabled,
      withDeleted = false
    } = actualPrivateOptions;
    const entityName = this.repository.metadata.name;
    const queryBuilder =
      this.getRepository(transactionManager).createQueryBuilder(entityName);
    const parsedFilters = (await this.processObjectAllowedFields<GenericObject>(
      filters!,
      {
        allowedFields: this.columNames,
        isEnabled: processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      }
    )) as GenericObject;
    if (!(allowCountWithoutFilters || Object.keys(parsedFilters).length > 0)) {
      throw new ApplicationError(
        'At least one filter field for counting is required.'
      );
    }
    const { where, include: includeFromFilters } = this.qb.parseFilters(
      entityName,
      parsedFilters,
      {
        fieldAliases: this.fieldAliases
      }
    );
    const include = this.qb.parseRelations(
      entityName,
      {
        unparsedInclude: optInclude,
        newIncludeItems: includeFromFilters
      },
      { allowedInclude: optInclude || [], throwErrorOnForbiddenInclude: true }
    );
    this.qb.buildQuery<Entity>(queryBuilder, {
      currentEntityName: this.getEntityTarget()!,
      deletedColumnName: this.deletedColumnName,
      entityManager: this.repository.manager,
      include,
      throwErrorOnForbiddenInclude: true,
      where,
      withDeleted
    });
    return await queryBuilder.getCount();
  }

  async create(
    data: Data['Create'],
    options?: CreateOptions,
    privateOptions?: CreatePrivateOptions
  ): Promise<Entity> {
    const actualOptions = options || {};
    const actualPrivateOptions = privateOptions || {};
    const { forceTransaction, transactionManager } = actualOptions;
    if (!transactionManager && forceTransaction) {
      return this.repository.manager.transaction((tm) => {
        return this.create(
          data,
          { ...actualOptions, transactionManager: tm },
          actualPrivateOptions
        );
      }) as Promise<Entity>;
    }
    const saveResult = (await this.save(
      Array.isArray(data) ? data[0] : data,
      transactionManager,
      {
        processObjectAllowedFieldsEnabled:
          actualPrivateOptions.processInputAllowedFieldsEnabled
      }
    )) as Entity;
    // TODO: automatic processManyToMany
    return saveResult;
  }

  // TODO: functionality for preventing delete while certain relations exist
  async delete(
    options: DeleteOptions,
    privateOptions?: DeletePrivateOptions
  ): Promise<DataDeleteResult<Entity>> {
    const {
      filters,
      forceTransaction,
      returnOriginalItems,
      transactionManager,
      softDelete = true
    } = options;
    const actualPrivateOptions = privateOptions || {};
    if (!transactionManager && forceTransaction) {
      return this.repository.manager.transaction((tm) => {
        return this.delete(
          { ...options, transactionManager: tm },
          actualPrivateOptions
        );
      }) as Promise<DataDeleteResult<Entity>>;
    }
    const { processFiltersAllowedFieldsEnabled, withDeleted } =
      actualPrivateOptions;
    const entityName = this.repository.metadata.name;
    const tableName = this.repository.metadata.tableName;
    const dataToReturn: DataUpdateResult<Entity> = {};
    const deleteType =
      softDelete && this.deletedColumnName ? 'softDelete' : 'delete';
    const queryBuilder = this.getRepository(transactionManager)
      .createQueryBuilder(entityName)
      [deleteType]();
    const parsedFilters = (await this.processObjectAllowedFields<GenericObject>(
      filters,
      {
        allowedFields: this.columNames,
        isEnabled: processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      }
    )) as GenericObject;
    if (Object.keys(parsedFilters).length === 0) {
      throw new ApplicationError(
        'At least one filter field for deletion is required.'
      );
    }
    const { where: parsedWhere, include } = this.qb.parseFilters(
      tableName,
      parsedFilters,
      {
        fieldAliases: this.fieldAliases
      }
    );
    const includeKeys = Object.keys(include);
    let where: { [fieldName: string]: ParsedFilter | undefined } = {};
    if (includeKeys.length > 0 || returnOriginalItems) {
      const findData = await this.find(
        {
          filters: parsedFilters,
          findAll: true,
          include: includeKeys.map((item) => {
            const [, ...itemData] = include[item].split('__');
            return itemData.join('.');
          }),
          transactionManager
        },
        { processFiltersAllowedFieldsEnabled: false, withDeleted }
      );
      if (findData.items.length === 0) {
        return {
          count: 0,
          ...(returnOriginalItems ? { originalItems: [] } : {})
        };
      }
      const { field, value } = this.buildPrimaryKeyWhereClause(findData.items);
      where[field] = value;
      dataToReturn.originalItems = findData.items;
    } else {
      where = parsedWhere;
    }
    this.qb.buildQuery<Entity>(queryBuilder, {
      currentEntityName: this.getEntityTarget()!,
      deletedColumnName: this.deletedColumnName,
      entityManager: this.repository.manager,
      throwErrorOnForbiddenInclude: true,
      where
    });
    try {
      const result = await queryBuilder.execute();
      return {
        ...dataToReturn,
        count: typeof result.affected === 'number' ? result.affected : undefined
      };
    } catch (e) {
      throw this.processDBError(e);
    }
  }

  protected async executeUpdate(
    queryBuilder: OrmUpdateQueryBuilder<Entity>,
    options: {
      findOptions: FindOptions;
      hasInclude: boolean;
      include: IncludeItems;
      returnData?: boolean;
      withDeleted: boolean;
    }
  ): Promise<Pick<DataUpdateResult<Entity>, 'count' | 'items'>> {
    const { findOptions, hasInclude, include, returnData, withDeleted } =
      options;
    try {
      if (!returnData) {
        const result = await queryBuilder.execute();
        return {
          count:
            typeof result.affected === 'number' ? result.affected : undefined
        };
      }
      // if returning is supported by the db, it's easy
      if (this.qb.returningSupported) {
        const result = await queryBuilder.returning('*').execute();
        // TODO: consider using generatedMaps, instead of raw (only applies to returningSupported=true)
        const returnedItems = result.raw as Entity[];
        return { count: returnedItems.length, items: returnedItems };
      }
      // otherwise, run a find on the db to get all items by the originally provided filters
      // that are already used for the update
      await queryBuilder.execute();
      const { items } = await this.find(findOptions, {
        processFiltersAllowedFieldsEnabled: false,
        withDeleted
      });
      // remove any related entities that might have been joined for the search
      const updatedItems = hasInclude
        ? this.stripRelationKeysFromItems(items, include)
        : items;
      return { count: updatedItems.length, items: updatedItems };
    } catch (e) {
      throw this.processDBError(e);
    }
  }

  async find(
    options: FindOptions,
    privateOptions?: FindPrivateOptions
  ): Promise<DataFindResults<Entity>> {
    const {
      filters,
      forceTransaction,
      page: optPage,
      perPage: optPerPage,
      findAll: optFindAll,
      include: optRelations,
      orderBy: optOrderBy,
      transactionManager
    } = options;
    const actualPrivateOptions = privateOptions || {};
    if (!transactionManager && forceTransaction) {
      return this.repository.manager.transaction((tm) => {
        return this.find(
          { ...options, transactionManager: tm },
          actualPrivateOptions
        );
      }) as Promise<DataFindResults<Entity>>;
    }
    const { getTotalCount = true, withDeleted = false } = actualPrivateOptions;
    const page = optPage
      ? Number.parseInt(optPage as unknown as string, 10)
      : 1; // make sure it's truly a number - it could come as string from GET requests
    const perPage = optPerPage
      ? Number.parseInt(optPerPage as unknown as string, 10)
      : Constants.DEFAULT_PER_PAGE; // same as above - must be a number
    const findAll = optFindAll === true || (optFindAll as unknown) === 'true';
    const findResults: DataFindResults<Entity> = {
      page: 1,
      perPage: 0,
      items: [],
      more: false
    };
    const entityName = this.repository.metadata.name;
    const processedFilters =
      (await this.processObjectAllowedFields<GenericObject>(filters || {}, {
        allowedFields: this.columNames,
        isEnabled: actualPrivateOptions.processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      })) as GenericObject;
    const queryBuilder =
      this.getRepository(transactionManager).createQueryBuilder(entityName);
    const { include, orderBy, where } = this.parseQueryData(entityName, {
      filters: processedFilters,
      include: optRelations,
      orderBy: optOrderBy
    });
    this.qb.buildQuery<Entity>(queryBuilder, {
      currentEntityName: this.getEntityTarget()!,
      deletedColumnName: this.deletedColumnName,
      entityManager: this.repository.manager,
      include,
      orderBy,
      select: options.select,
      throwErrorOnForbiddenInclude: true,
      where,
      withDeleted
    });
    if (!findAll) {
      queryBuilder.skip((page - 1) * perPage).take(perPage + 1);
      findResults.page = page;
      findResults.perPage = perPage;
    }
    const items: Entity[] = await queryBuilder.getMany();
    if (findAll) {
      findResults.perPage = items.length;
    } else {
      if (items.length === perPage + 1) {
        items.pop();
        findResults.more = true;
      }
      if (getTotalCount) {
        findResults.totalCount = await this.count(
          { ...options, filters: processedFilters },
          { allowCountWithoutFilters: true }
        );
      }
    }
    findResults.items = items;
    return findResults;
  }

  // TODO: requirePrimaryKeys
  async findOne(
    options: FindOneOptions,
    privateOptions?: FindOnePrivateOptions
  ): Promise<Entity | null> {
    const {
      filters,
      forceTransaction,
      transactionManager,
      selectOperator,
      include: optRelations,
      orderBy: optOrderBy
    } = options;
    const actualPrivateOptions = privateOptions || {};
    if (!transactionManager && forceTransaction) {
      return this.repository.manager.transaction((tm) => {
        return this.findOne(
          { ...options, transactionManager: tm },
          actualPrivateOptions
        );
      }) as Promise<Entity | null>;
    }
    const { withDeleted = false } = actualPrivateOptions;
    const entityName = this.repository.metadata.name;
    const queryBuilder =
      this.getRepository(transactionManager).createQueryBuilder(entityName);
    const parsedFilters = (await this.processObjectAllowedFields<GenericObject>(
      filters,
      {
        allowedFields: this.columNames,
        isEnabled: actualPrivateOptions.processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      }
    )) as GenericObject;
    if (Object.keys(parsedFilters).length === 0) {
      throw new ApplicationError(
        'At least one filter field is required for the findOne method.'
      );
    }
    const { include, orderBy, where } = this.parseQueryData(entityName, {
      filters: parsedFilters,
      include: optRelations,
      orderBy: optOrderBy,
      selectOperator: selectOperator as DataSelectOperator
    });
    this.qb.buildQuery<Entity>(queryBuilder, {
      currentEntityName: this.getEntityTarget()!,
      deletedColumnName: this.deletedColumnName,
      entityManager: this.repository.manager,
      include,
      orderBy,
      select: options.select,
      throwErrorOnForbiddenInclude: true,
      where,
      withDeleted
    });
    return await queryBuilder.getOne();
  }

  getEntityTarget(): string | undefined {
    const target = this.repository.target;
    if (typeof target === 'string') {
      return target;
    }
    if (typeof target === 'object' && target !== null) {
      return (target as { options?: { name?: string } }).options?.name;
    }
    return undefined;
  }

  protected getRelationColumnAliases(
    relations: RDBEntityServiceRelationItem[],
    pathPrefix: string,
    depth: number,
    maxDepth: number
  ): Record<string, string> {
    let relationColumnAliases: Record<string, string> = {};
    for (const relationItemName in relations) {
      const { propertyName: relationName, type } = relations[relationItemName];
      const { columns = [], relations: innerRelations = [] } =
        this.repository.manager.getRepository(type).metadata;
      const relationPath = `${pathPrefix}${relationName}`;
      for (const columnData of columns) {
        const { databaseName, propertyName } = columnData;
        if (databaseName !== propertyName) {
          relationColumnAliases[`${relationPath}.${propertyName}`] =
            databaseName;
        }
      }
      if (depth < maxDepth) {
        relationColumnAliases = {
          ...relationColumnAliases,
          ...this.getRelationColumnAliases(
            innerRelations,
            `${relationPath}.`,
            depth + 1,
            maxDepth
          )
        };
      }
    }
    return relationColumnAliases;
  }

  protected getRepository(
    transactionManager?: RDBEntityManager
  ): RDBRepository<Entity> {
    if (transactionManager) {
      return transactionManager.getRepository<Entity>(this.repository.target);
    }
    return this.repository;
  }

  protected parseQueryData(
    entityName: string,
    data: {
      filters: GenericObject;
      include?: string[];
      orderBy?: FindOptions['orderBy'];
      selectOperator?: DataSelectOperator;
    }
  ): {
    include: IncludeItems;
    orderBy: DataOrderBy[];
    where: GenericObject<ParsedFilter | undefined>;
  } {
    const { filters, include: optRelations, orderBy: optOrderBy } = data;
    const { where, include: includeFromFilters } = this.qb.parseFilters(
      entityName,
      filters,
      {
        fieldAliases: this.fieldAliases,
        operator: data.selectOperator
      }
    );
    let include: IncludeItems = { ...includeFromFilters };
    let orderBy: DataOrderBy[] = [];
    if (optOrderBy) {
      const parsedOrderByData = this.qb.parseOrderBy(entityName, optOrderBy);
      include = { ...parsedOrderByData.include, ...include };
      orderBy = [...parsedOrderByData.orderBy];
    }
    return {
      include: this.qb.parseRelations(
        entityName,
        {
          unparsedInclude: optRelations,
          newIncludeItems: include
        },
        {
          allowedInclude: optRelations || [],
          throwErrorOnForbiddenInclude: true
        }
      ),
      orderBy,
      where
    };
  }

  /*
   * Converts the known DB errors (see handledErrorCodes) into ApplicationErrors with status 400.
   * Any other error is returned as is. The result is meant to be thrown by the caller.
   */
  protected processDBError(e: unknown): unknown {
    const error = e as Record<string, unknown>;
    const errorMessage = (error.message as string) || '';
    if (!RDBEntityService.handledErrorCodes.has(`${String(error.code)}`)) {
      return e;
    }
    // TODO: move this functionality out of here and make this abstract
    if (error.code === PostgresErrorCode.UniqueViolation) {
      const extractVariableName = new RegExp(/^Key \((.*)\)=(.*)$/gu);
      const result = extractVariableName.exec(errorMessage);
      return new ApplicationError(
        `${String(error.table)}: ${result ? result[1] : 'a column value you have provided'} needs to be unique`,
        { cause: e, statusCode: HttpStatus.BAD_REQUEST }
      );
    }
    // yes, I am a grammer n*zi :)
    return new ApplicationError(
      `[RBDEntityService][${String(error.code)}]: ${errorMessage}${errorMessage.endsWith('.') ? '' : '.'}`,
      {
        cause: e,
        statusCode: HttpStatus.BAD_REQUEST
      }
    );
  }

  protected async processManyToMany<RelationItemsData>(
    data: {
      counterpartColumns: ProcessManyToManyColumnSettingsItem[];
      currentEntityColumns: ProcessManyToManyColumnSettingsItem[];
      currentEntityItems: Entity[];
      extraColumns?: ProcessManyToManyColumnSettingsItem[];
      items: DataRelationItem<RelationItemsData>[];
      tableName: string;
    },
    options?: { transactionManager?: RDBEntityManager }
  ): Promise<void> {
    const actualOptions = options || {};
    const { transactionManager } = actualOptions;
    // the transaction here is mandatory
    if (!transactionManager) {
      return this.repository.manager.transaction((tm) => {
        return this.processManyToMany(data, {
          ...actualOptions,
          transactionManager: tm
        });
      }) as Promise<void>;
    }
    const {
      counterpartColumns,
      currentEntityColumns,
      currentEntityItems,
      extraColumns,
      items,
      tableName
    } = data;
    const { columnQuotesSymbol: cqs } = this.qb;
    let deleteQuery = `delete from ${cqs}${tableName}${cqs} where `;
    let deleteQueryItem = '(';
    let deleteQueryValues: unknown[] = [];
    let insertQuery = `insert into ${cqs}${tableName}${cqs} (`;
    let insertQueryItem = '(';
    let insertQueryValues: unknown[] = [];
    let runDeleteQuery = false;
    let runInsertQuery = false;
    currentEntityColumns.forEach((columnNameData) => {
      const targetColumnName =
        columnNameData.targetColumnName || columnNameData.sourceColumnName;
      insertQuery += `${cqs}${targetColumnName}${cqs}, `;
      insertQueryItem += '?, ';
      deleteQueryItem += `${cqs}${targetColumnName}${cqs} = ? and `;
    });
    counterpartColumns.forEach((columnNameData) => {
      const targetColumnName =
        columnNameData.targetColumnName || columnNameData.sourceColumnName;
      insertQuery += `${cqs}${targetColumnName}${cqs}, `;
      insertQueryItem += '?, ';
      deleteQueryItem += `${cqs}${targetColumnName}${cqs} = ? and `;
    });
    if (extraColumns?.length) {
      extraColumns.forEach((columnNameData) => {
        insertQuery += `${cqs}${columnNameData.targetColumnName || columnNameData.sourceColumnName}${cqs}, `;
        insertQueryItem += '?, ';
      });
    }
    insertQuery = `${insertQuery.substring(0, insertQuery.length - 2)}) values `;
    insertQueryItem = `${insertQueryItem.substring(0, insertQueryItem.length - 2)})`;
    deleteQueryItem = `${
      // oxlint-disable-next-line eslint/no-magic-numbers -- False positive.
      deleteQueryItem.substring(0, deleteQueryItem.length - 4)
    })`;
    items.forEach((item) => {
      const { deleted, ...itemData } = item;
      const itemColumnValues = [
        ...counterpartColumns.map(
          (columnNameData) =>
            itemData[columnNameData.sourceColumnName as keyof typeof itemData]
        ),
        ...(extraColumns?.map(
          (columnNameData) =>
            itemData[columnNameData.sourceColumnName as keyof typeof itemData]
        ) || [])
      ];
      if (deleted) {
        if (runDeleteQuery) {
          deleteQuery += ' or ';
        } else {
          runDeleteQuery = true;
        }
        deleteQuery += deleteQueryItem;
        currentEntityItems.forEach((currentEntityItem) => {
          deleteQueryValues = [
            ...deleteQueryValues,
            ...currentEntityColumns.map(
              (columnNameData) =>
                currentEntityItem[columnNameData.sourceColumnName]
            ),
            ...itemColumnValues
          ];
        });
        return;
      }
      if (runInsertQuery) {
        insertQuery += ', ';
      } else {
        runInsertQuery = true;
      }
      insertQuery += insertQueryItem;
      currentEntityItems.forEach((currentEntityItem) => {
        insertQueryValues = [
          ...insertQueryValues,
          ...currentEntityColumns.map(
            (columnNameData) =>
              currentEntityItem[columnNameData.sourceColumnName]
          ),
          ...itemColumnValues
        ];
      });
    });
    // oxlint-disable-next-line typescript/no-unnecessary-condition -- False positive.
    if (runDeleteQuery) {
      await transactionManager.query(deleteQuery, deleteQueryValues);
    }
    // oxlint-disable-next-line typescript/no-unnecessary-condition -- False positive.
    if (runInsertQuery) {
      await transactionManager.query(`${insertQuery}`, insertQueryValues);
    }
  }

  // protected async processOneToMany<RelationItemsData>(
  //   data: {
  //     counterpartPrimaryKeys?: string[];
  //     currentEntityForeignKeys: string[];
  //     currentEntityItems: Entity[];
  //     relatedEntityItems: DataRelationItem<RelationItemsData>[];
  //   },
  //   options?: { transactionManager?: RDBEntityManager }
  // ): Promise<void> {
  //   const actualOptions = options || {};
  //   const { transactionManager } = actualOptions;
  //   // the transaction here is also mandatory
  //   if (!transactionManager) {
  //     return this.repository.manager.transaction(tm => {
  //       return this.processOneToMany(data, { ...actualOptions, transactionManager: tm });
  //     }) as Promise<void>;
  //   }
  //   const { primaryKeys } = this;
  //   const { columnQuotesSymbol: cqs } = this.qb;
  //   const { counterpartPrimaryKeys, currentEntityForeignKeys, currentEntityItems, relatedEntityItems } = data;
  // }

  // // TODO: functionality for the delete method
  // protected async processRelationsData(
  //   data: Data['Create'] | Data['Update'],
  //   options?: ProcessRelationsDataOptions<Entity>
  // ): Promise<void> {
  //   const actualOptions = options || ({} as ProcessRelationsDataOptions<Entity>);
  //   const { transactionManager } = actualOptions;
  //   // the transaction here is mandatory too
  //   if (!transactionManager) {
  //     return this.repository.manager.transaction(tm => {
  //       return this.processRelationsData(data, { ...actualOptions, transactionManager: tm });
  //     }) as Promise<void>;
  //   }
  //   const {  } = this;
  //   for (const fieldName in data) {
  //     // if ()
  //     this.repository.manager.getRepository()
  //   }
  // }

  protected async save<DataToSave = unknown, ReturnData = unknown>(
    data: DataToSave,
    transactionManager?: RDBEntityManager,
    options?: { processObjectAllowedFieldsEnabled?: boolean }
  ): Promise<ReturnData> {
    const { columNames, repository } = this;
    const { processObjectAllowedFieldsEnabled } = options || {};
    const dataToSave: DataToSave | DataToSave[] =
      await this.processObjectAllowedFields<DataToSave>(data, {
        allowedFields: columNames,
        isEnabled: processObjectAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Input
      });
    try {
      if (transactionManager) {
        return (await transactionManager.save(
          repository.target,
          dataToSave as Partial<Entity>
        )) as ReturnData;
      }
      return (await repository.save(
        dataToSave as Partial<Entity>
      )) as ReturnData;
    } catch (e) {
      throw this.processDBError(e);
    }
  }

  protected stripRelationKeysFromItems(
    items: Entity[],
    include: IncludeItems
  ): Entity[] {
    const keysToDelete: string[] = [];
    for (const includeEntityName in include) {
      keysToDelete.push(includeEntityName.split('.')[1]);
    }
    return items.map((item) => {
      keysToDelete.forEach((keyToDelete) => {
        delete item[keyToDelete];
      });
      return item;
    });
  }

  async update(
    data: Data['Update'],
    options: UpdateOptions,
    privateOptions?: UpdatePrivateOptions
  ): Promise<DataUpdateResult<Entity>> {
    const { columNames, repository } = this;
    const {
      filters,
      forceTransaction,
      returnData,
      returnOriginalItems,
      transactionManager
    } = options;
    const {
      processFiltersAllowedFieldsEnabled,
      processInputAllowedFieldsEnabled,
      withDeleted = false
    } = privateOptions || {};
    if (!transactionManager && forceTransaction) {
      return repository.manager.transaction((tm) => {
        return this.update(
          data,
          { ...options, transactionManager: tm },
          privateOptions
        );
      }) as Promise<DataUpdateResult<Entity>>;
    }
    const dataToUpdate = (await this.processObjectAllowedFields(
      Array.isArray(data) ? data[0] : data,
      {
        allowedFields: columNames,
        isEnabled: processInputAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Input
      }
    )) as Partial<Entity>;
    if (Object.keys(dataToUpdate).length === 0) {
      throw new ApplicationError('At least one field for update is required.');
    }
    const entityName = repository.metadata.name;
    const tableName = repository.metadata.tableName;
    const processedFilters =
      (await this.processObjectAllowedFields<GenericObject>(filters, {
        allowedFields: this.columNames,
        isEnabled: processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      })) as GenericObject;
    if (Object.keys(processedFilters).length === 0) {
      throw new ApplicationError(
        'At least one filter field for update is required.'
      );
    }
    const queryBuilder = this.getRepository(transactionManager)
      .createQueryBuilder(entityName)
      .update()
      .set(dataToUpdate);
    const { where: parsedWhere, include } = this.qb.parseFilters(
      tableName,
      processedFilters,
      {
        fieldAliases: this.fieldAliases
      }
    );
    const includeKeys = Object.keys(include);
    let includeParsedForFind: string[] = [];
    let originalItems: Entity[] = [];
    let where: { [fieldName: string]: ParsedFilter | undefined } = {};
    if (includeKeys.length > 0 || returnOriginalItems) {
      includeParsedForFind = includeKeys.map((item) => {
        const [, ...itemData] = include[item].split('__');
        return itemData.join('.');
      });
      const findData = await this.find(
        {
          filters: processedFilters,
          findAll: true,
          include: includeParsedForFind,
          transactionManager
        },
        { processFiltersAllowedFieldsEnabled: false, withDeleted }
      );
      if (findData.items.length === 0) {
        return {
          count: 0,
          ...(returnData ? { items: [] } : {}),
          ...(returnOriginalItems ? { originalItems: [] } : {})
        };
      }
      const { field, value } = this.buildPrimaryKeyWhereClause(findData.items);
      originalItems = this.stripRelationKeysFromItems(findData.items, include);
      where[field] = value;
    } else {
      where = parsedWhere;
    }
    this.qb.buildQuery<Entity>(queryBuilder, {
      currentEntityName: this.getEntityTarget()!,
      deletedColumnName: this.deletedColumnName,
      entityManager: this.repository.manager,
      throwErrorOnForbiddenInclude: true,
      where,
      withDeleted
    });
    const dataToReturn: DataUpdateResult<Entity> = {};
    if (returnOriginalItems) {
      dataToReturn.originalItems = originalItems;
    }
    return {
      ...dataToReturn,
      ...(await this.executeUpdate(queryBuilder, {
        findOptions: {
          filters: processedFilters,
          findAll: true,
          include: includeParsedForFind,
          transactionManager
        },
        hasInclude: includeKeys.length > 0,
        include,
        returnData,
        withDeleted
      }))
    };
  }
}
