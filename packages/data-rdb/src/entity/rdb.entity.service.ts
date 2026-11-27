import { HttpStatus } from '@nestjs/common';

import {
  AppConfigCommonDataEntityServiceSettings,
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
import { OrmUpdateQueryBuilderUpdateResult } from '../ormQueryBuilder/rdb.ormQueryBuilder.js';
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
  UpdateOptions,
  UpdatePrivateOptions
} from './rdb.entity.service.definitions.js';

// the relations are walked up to this depth, since the related entities can refer back to the entity
const RELATION_COLUMN_ALIASES_MAX_DEPTH = 3;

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
  protected fieldAliases?: Record<string, string>;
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
    super(configProvider, qb.dataModuleName, logger);
    const { columns } = schema.options;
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
    // TODO: find out how to get the primary keys data for the related items
    // console.log('====>', this.repository.metadata?.deleteDateColumn);
  }

  protected addRelationColumnAliases(
    fieldAliases: Record<string, string>,
    metadata: RDBRepository<Entity>['metadata'],
    pathPrefix: string,
    depth: number
  ): void {
    const relations = metadata.relations || [];
    for (const i in relations) {
      const relation = relations[i];
      const relatedMetadata = this.repository.manager.getRepository(
        relation.type
      ).metadata;
      const relationPath = `${pathPrefix}${relation.propertyName}`;
      const columns = relatedMetadata.columns || [];
      for (const j in columns) {
        const { databaseName, propertyName } = columns[j];
        if (databaseName !== propertyName) {
          fieldAliases[`${relationPath}.${propertyName}`] = databaseName;
        }
      }
      if (depth < RELATION_COLUMN_ALIASES_MAX_DEPTH) {
        this.addRelationColumnAliases(
          fieldAliases,
          relatedMetadata,
          `${relationPath}.`,
          depth + 1
        );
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
        fieldAliases: this.getFieldAliases()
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
        fieldAliases: this.getFieldAliases()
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
    let where: { [fieldName: string]: ParsedFilter | undefined } = {};
    let include: IncludeItems = {};
    let orderBy: DataOrderBy[] = [];
    if (Object.keys(processedFilters).length > 0) {
      const parsedFiltersData = this.qb.parseFilters(
        entityName,
        processedFilters,
        {
          fieldAliases: this.getFieldAliases()
        }
      );
      where = { ...parsedFiltersData.where };
      include = { ...parsedFiltersData.include };
    }
    if (optOrderBy) {
      const parsedOrderByData = this.qb.parseOrderBy(entityName, optOrderBy);
      include = { ...parsedOrderByData.include, ...include };
      orderBy = [...parsedOrderByData.orderBy];
    }
    include = this.qb.parseRelations(
      entityName,
      {
        unparsedInclude: optRelations,
        newIncludeItems: include
      },
      { allowedInclude: optRelations || [], throwErrorOnForbiddenInclude: true }
    );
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
    let include: IncludeItems = {};
    const { where, include: includeFromFilters } = this.qb.parseFilters(
      entityName,
      parsedFilters,
      {
        fieldAliases: this.getFieldAliases(),
        operator: selectOperator as DataSelectOperator
      }
    );
    include = { ...includeFromFilters };
    let orderBy: DataOrderBy[] = [];
    if (optOrderBy) {
      const parsedOrderByData = this.qb.parseOrderBy(entityName, optOrderBy);
      include = { ...parsedOrderByData.include, ...include };
      orderBy = [...parsedOrderByData.orderBy];
    }
    include = this.qb.parseRelations(
      entityName,
      {
        unparsedInclude: optRelations,
        newIncludeItems: include
      },
      { allowedInclude: optRelations || [], throwErrorOnForbiddenInclude: true }
    );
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

  // the entity's column aliases, together with the aliases of its relations' columns, whose keys are the relation paths
  // (e.g. courseType.name); built on the first use, since the related entities' metadata isn't complete before that
  protected getFieldAliases(): Record<string, string> {
    if (!this.fieldAliases) {
      const fieldAliases = { ...this.columnAliases };
      this.addRelationColumnAliases(
        fieldAliases,
        this.repository.metadata,
        '',
        1
      );
      this.fieldAliases = fieldAliases;
    }
    return this.fieldAliases;
  }

  protected getSettings(): AppConfigCommonDataEntityServiceSettings {
    return {
      ...this.settings,
      ...this.settingsPerEntity[this.repository.metadata.name]
    };
  }

  protected getRepository(
    transactionManager?: RDBEntityManager
  ): RDBRepository<Entity> {
    if (transactionManager) {
      return transactionManager.getRepository<Entity>(this.repository.target);
    }
    return this.repository;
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
        fieldAliases: this.getFieldAliases()
      }
    );
    const includeKeys = Object.keys(include);
    const hasInclude = includeKeys.length;
    let includeParsedForFind: string[] = [];
    let originalItems: Entity[] = [];
    let where: { [fieldName: string]: ParsedFilter | undefined } = {};
    if (hasInclude || returnOriginalItems) {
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
    try {
      // find the updated data
      if (returnData) {
        let result: OrmUpdateQueryBuilderUpdateResult;
        // if returning is supported by the db, it's easy
        if (this.qb.returningSupported) {
          result = await queryBuilder.returning('*').execute();
        }
        // otherwise, run a find on the db to get all items by the originally provided filters
        // that are already used for the update
        else {
          result = await queryBuilder.execute();
          let { items: updatedItems } = await this.find(
            {
              filters: processedFilters,
              findAll: true,
              include: includeParsedForFind,
              transactionManager
            },
            { processFiltersAllowedFieldsEnabled: false, withDeleted }
          );
          // remove any related entities that might have been joined for the search
          if (hasInclude) {
            updatedItems = this.stripRelationKeysFromItems(
              updatedItems,
              include
            );
          }
          result.raw = updatedItems;
        }
        // TODO: consider using generatedMaps, instead of raw (only applies to returningSupported=true)
        dataToReturn.count = (result.raw as Entity[]).length;
        dataToReturn.items = result.raw as Entity[];
      } else {
        const result = await queryBuilder.execute();
        dataToReturn.count =
          typeof result.affected === 'number' ? result.affected : undefined;
      }
      return dataToReturn;
    } catch (e) {
      throw this.processDBError(e);
    }
  }
}
