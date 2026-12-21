import { HttpStatus, Inject } from '@nestjs/common';

import {
  AppConfigCommonDataRDB,
  ApplicationError,
  DataDefaultData,
  DataDeleteResult,
  DataEntityService,
  DataFindResults,
  DataOrderBy,
  DataRelationItem,
  DataSelectOperator,
  DataUpdateResult,
  GenericObject,
  ProcessObjectAllowedFieldsType
} from '@node-c/core';

import { Constants } from '../common/definitions/common.constants.js';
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
  RDBEntityServiceManyToManyData,
  RDBEntityServiceManyToManyRelation,
  RDBEntityServiceRelationItem,
  UpdateOptions,
  UpdatePrivateOptions
} from './rdb.entity.service.definitions.js';

// TODO: enforce select to be always set to the primary key for the count method
// TODO: support update of multiple items in the update method
// TODO: bulkUpdate and bulkUpsert methods
export class RDBEntityService<
  Entity extends GenericObject<unknown>,
  Data extends DataDefaultData<Entity> = DataDefaultData<Entity>
> extends DataEntityService<Entity> {
  protected _fieldAliases?: Record<string, string>;
  protected columnAliases: Record<string, string>;
  protected columNames: string[];
  protected deletedColumnName?: string;
  protected manyToManyRelations?: Record<
    string,
    RDBEntityServiceManyToManyRelation
  >;
  protected primaryKeys: string[];
  @Inject(SQLQueryBuilderService)
  protected qb: SQLQueryBuilderService;
  protected relationItems: RDBEntityServiceRelationItem[];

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

  // the relation column aliases come from the config, which the property injection sets after the constructor
  protected get fieldAliases(): Record<string, string> | undefined {
    const { _fieldAliases, relationItems } = this;
    if (_fieldAliases || relationItems.length === 0) {
      return _fieldAliases;
    }
    const {
      relationColumnAliasesDepth = Constants.DEFAULT_RELATION_COLUMN_ALIASES_DEPTH
    } = this.configProvider.config.data[
      this.dataModuleName
    ] as AppConfigCommonDataRDB;
    this._fieldAliases = {
      ...this.columnAliases,
      ...this.getRelationColumnAliases(
        relationItems,
        '',
        1,
        relationColumnAliasesDepth
      )
    };
    return this._fieldAliases;
  }

  constructor(
    protected repository: RDBRepository<Entity>,
    protected schema: RDBEntitySchema
  ) {
    super(schema.options.name);
    const { columns, relations = {} } = schema.options;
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
    this.relationItems = [];
    for (const relationName in relations) {
      const relationsItem = relations[relationName];
      if (!relationsItem) {
        continue;
      }
      this.relationItems.push({
        propertyName: relationName,
        type: relationsItem.target
      });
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
    const itemsData: GenericObject[] = [];
    const itemsManyToManyData: RDBEntityServiceManyToManyData[] = [];
    let hasRelationData = false;
    for (const item of data) {
      const manyToManyData = this.extractManyToManyData(item);
      itemsData.push(manyToManyData.data);
      itemsManyToManyData.push(manyToManyData);
      if (!hasRelationData && manyToManyData.hasRelationData) {
        hasRelationData = true;
      }
    }
    if (!transactionManager && (forceTransaction || hasRelationData)) {
      return this.repository.manager.transaction((tm) => {
        return this.bulkCreate(
          data,
          { ...actualOptions, transactionManager: tm },
          actualPrivateOptions
        );
      }) as Promise<Entity[]>;
    }
    const savedItems = await this.save<GenericObject[], Entity[]>(
      itemsData,
      transactionManager,
      {
        processObjectAllowedFieldsEnabled: processInputAllowedFieldsEnabled
      }
    );
    for (
      let itemIndex = 0;
      itemIndex < itemsManyToManyData.length;
      itemIndex++
    ) {
      const { hasRelationData: itemHasRelationData, relationData } =
        itemsManyToManyData[itemIndex];
      if (itemHasRelationData) {
        await this.processManyToManyForItems(
          [savedItems[itemIndex]],
          relationData,
          transactionManager!
        );
      }
    }
    return savedItems;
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
    const parsedFilters = await this.processObjectAllowedFields<GenericObject>(
      filters!,
      {
        isEnabled: processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      }
    );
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
    const {
      data: dataToSave,
      hasRelationData,
      relationData
    } = this.extractManyToManyData(data);
    if (!transactionManager && (forceTransaction || hasRelationData)) {
      return this.repository.manager.transaction((tm) => {
        return this.create(
          data,
          { ...actualOptions, transactionManager: tm },
          actualPrivateOptions
        );
      }) as Promise<Entity>;
    }
    const saveResult = await this.save<GenericObject, Entity>(
      dataToSave,
      transactionManager,
      {
        processObjectAllowedFieldsEnabled:
          actualPrivateOptions.processInputAllowedFieldsEnabled
      }
    );
    if (hasRelationData) {
      await this.processManyToManyForItems(
        [saveResult],
        relationData,
        transactionManager!
      );
    }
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
    const parsedFilters = await this.processObjectAllowedFields<GenericObject>(
      filters,
      {
        isEnabled: processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      }
    );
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
      if (returnOriginalItems) {
        dataToReturn.originalItems = findData.items;
      }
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
    dataToUpdate: Partial<Entity>,
    options: {
      items: Entity[];
      returnData?: boolean;
      transactionManager?: RDBEntityManager;
      where: GenericObject<ParsedFilter | undefined>;
      withDeleted: boolean;
    }
  ): Promise<Pick<DataUpdateResult<Entity>, 'count' | 'items'>> {
    const { items, returnData, transactionManager, where, withDeleted } =
      options;
    if (Object.keys(dataToUpdate).length === 0) {
      return { count: items.length, ...(returnData ? { items } : {}) };
    }
    const queryBuilder = this.getRepository(transactionManager)
      .createQueryBuilder(this.repository.metadata.name)
      .update()
      .set(dataToUpdate);
    this.qb.buildQuery<Entity>(queryBuilder, {
      currentEntityName: this.getEntityTarget()!,
      deletedColumnName: this.deletedColumnName,
      entityManager: this.repository.manager,
      throwErrorOnForbiddenInclude: true,
      where,
      withDeleted
    });
    try {
      if (!returnData) {
        const result = await queryBuilder.execute();
        return {
          count:
            typeof result.affected === 'number' ? result.affected : undefined
        };
      }
      await queryBuilder.execute();
      // the update can change the fields of the filters, so the rows are read again by their primary keys
      const isPrimaryKey: GenericObject<boolean | undefined> = {};
      for (const primaryKey of this.primaryKeys) {
        isPrimaryKey[primaryKey] = true;
      }
      const primaryKeyFilters: GenericObject<unknown>[] = [];
      for (const item of items) {
        const primaryKeyFilter: GenericObject<unknown> = {};
        for (const fieldName in item) {
          if (isPrimaryKey[fieldName]) {
            primaryKeyFilter[fieldName] = item[fieldName];
          }
        }
        primaryKeyFilters.push(primaryKeyFilter);
      }
      const { items: updatedItems } = await this.find(
        {
          filters: { [DataSelectOperator.Or]: primaryKeyFilters },
          findAll: true,
          transactionManager
        },
        { processFiltersAllowedFieldsEnabled: false, withDeleted }
      );
      return { count: updatedItems.length, items: updatedItems };
    } catch (e) {
      throw this.processDBError(e);
    }
  }

  protected extractManyToManyData(
    item: GenericObject
  ): RDBEntityServiceManyToManyData {
    const manyToManyRelations = this.getManyToManyRelations();
    const data: GenericObject = {};
    const relationData: RDBEntityServiceManyToManyData['relationData'] = {};
    let hasRelationData = false;
    for (const fieldName in item) {
      const fieldValue = item[fieldName];
      if (!Object.hasOwn(manyToManyRelations, fieldName)) {
        data[fieldName] = fieldValue;
        continue;
      }
      if (!Array.isArray(fieldValue)) {
        throw new ApplicationError(
          `The value of the many-to-many field "${fieldName}" must be an array.`
        );
      }
      relationData[fieldName] = fieldValue;
      hasRelationData = true;
    }
    return { data, hasRelationData, relationData };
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
      await this.processObjectAllowedFields<GenericObject>(filters || {}, {
        isEnabled: actualPrivateOptions.processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      });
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
  // the items are found before the update, since it can change the fields of the filters
  protected async findItemsToUpdate(data: {
    findOptions: FindOptions;
    hasInclude: boolean;
    hasRelationData: boolean;
    include: IncludeItems;
    parsedWhere: GenericObject<ParsedFilter | undefined>;
    returnData?: boolean;
    returnOriginalItems?: boolean;
    withDeleted: boolean;
  }): Promise<{
    items?: Entity[];
    where: GenericObject<ParsedFilter | undefined>;
  }> {
    const {
      findOptions,
      hasInclude,
      hasRelationData,
      include,
      parsedWhere,
      returnData,
      returnOriginalItems,
      withDeleted
    } = data;
    if (
      !hasInclude &&
      !returnData &&
      !returnOriginalItems &&
      !hasRelationData
    ) {
      return { where: parsedWhere };
    }
    const { items } = await this.find(findOptions, {
      processFiltersAllowedFieldsEnabled: false,
      withDeleted
    });
    if (items.length === 0) {
      return { items, where: {} };
    }
    const { field, value } = this.buildPrimaryKeyWhereClause(items);
    return {
      items: this.stripRelationKeysFromItems(items, include),
      where: { [field]: value }
    };
  }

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
    const parsedFilters = await this.processObjectAllowedFields<GenericObject>(
      filters,
      {
        isEnabled: actualPrivateOptions.processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      }
    );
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

  getColumnNames(): string[] {
    return this.columNames;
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

  /*
   * The relations are read on first use, since the injected repository can still be a placeholder in the constructor
   * (e.g. with useExisting providers). The junction table's columns are defined on the owning side, so on the
   * inverse side they're swapped.
   */
  protected getManyToManyRelations(): Record<
    string,
    RDBEntityServiceManyToManyRelation
  > {
    if (this.manyToManyRelations) {
      return this.manyToManyRelations;
    }
    const manyToManyRelations: Record<
      string,
      RDBEntityServiceManyToManyRelation
    > = {};
    const relations = this.repository.metadata.manyToManyRelations || [];
    for (const relation of relations) {
      const { isOwning, propertyName } = relation;
      const { inverseColumns, ownerColumns, tableName } =
        relation.junctionEntityMetadata!;
      const currentEntityColumns: ProcessManyToManyColumnSettingsItem[] = [];
      const counterpartColumns: ProcessManyToManyColumnSettingsItem[] = [];
      if (isOwning) {
        for (const column of ownerColumns) {
          currentEntityColumns.push({
            sourceColumnName: column.referencedColumn!.propertyName,
            targetColumnName: column.databaseName
          });
        }
        for (const column of inverseColumns) {
          counterpartColumns.push({
            sourceColumnName: column.referencedColumn!.propertyName,
            targetColumnName: column.databaseName
          });
        }
      } else {
        for (const column of ownerColumns) {
          counterpartColumns.push({
            sourceColumnName: column.referencedColumn!.propertyName,
            targetColumnName: column.databaseName
          });
        }
        for (const column of inverseColumns) {
          currentEntityColumns.push({
            sourceColumnName: column.referencedColumn!.propertyName,
            targetColumnName: column.databaseName
          });
        }
      }
      manyToManyRelations[propertyName] = {
        counterpartColumns,
        currentEntityColumns,
        tableName
      };
    }
    this.manyToManyRelations = manyToManyRelations;
    return manyToManyRelations;
  }

  getPrimaryKeys(): string[] {
    return this.primaryKeys;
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

  protected parseUpdateFilters(processedFilters: GenericObject): {
    include: IncludeItems;
    includeParsedForFind: string[];
    where: { [fieldName: string]: ParsedFilter | undefined };
  } {
    const { include, where } = this.qb.parseFilters(
      this.repository.metadata.tableName,
      processedFilters,
      { fieldAliases: this.fieldAliases }
    );
    const includeParsedForFind: string[] = [];
    for (const includeKey in include) {
      const [, ...itemData] = include[includeKey].split('__');
      includeParsedForFind.push(itemData.join('.'));
    }
    return { include, includeParsedForFind, where };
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
      items: DataRelationItem<RelationItemsData>[];
      tableName: string;
    },
    options: { transactionManager: RDBEntityManager }
  ): Promise<void> {
    const { transactionManager } = options;
    const {
      counterpartColumns,
      currentEntityColumns,
      currentEntityItems,
      items,
      tableName
    } = data;
    const { columnQuotesSymbol: cqs } = this.qb;
    const columnNames: string[] = [];
    const deleteConditions: string[] = [];
    const deleteGroups: string[] = [];
    const deleteValues: unknown[] = [];
    const insertGroups: string[] = [];
    const insertPlaceholders: string[] = [];
    const insertValues: unknown[] = [];
    const junctionColumns = [...currentEntityColumns, ...counterpartColumns];
    for (const column of junctionColumns) {
      const columnName = `${cqs}${column.targetColumnName}${cqs}`;
      columnNames.push(columnName);
      deleteConditions.push(`${columnName} = ?`);
      insertPlaceholders.push('?');
    }
    const deleteGroup = `(${deleteConditions.join(' and ')})`;
    const insertGroup = `(${insertPlaceholders.join(', ')})`;
    const groups: Record<string, { deleted: boolean; values: unknown[] }> = {};
    for (const item of items) {
      const { deleted, ...itemData } = item;
      const counterpartValues: unknown[] = [];
      for (const column of counterpartColumns) {
        counterpartValues.push(
          itemData[column.sourceColumnName as keyof typeof itemData]
        );
      }
      for (const currentEntityItem of currentEntityItems) {
        const groupValues: unknown[] = [];
        for (const column of currentEntityColumns) {
          groupValues.push(currentEntityItem[column.sourceColumnName]);
        }
        groupValues.push(...counterpartValues);
        const groupKey = JSON.stringify(groupValues);
        if (deleted) {
          groups[groupKey] = { deleted: true, values: groupValues };
          continue;
        }
        if (!Object.hasOwn(groups, groupKey)) {
          groups[groupKey] = { deleted: false, values: groupValues };
        }
      }
    }
    for (const groupKey in groups) {
      const group = groups[groupKey];
      if (group.deleted) {
        deleteGroups.push(deleteGroup);
        deleteValues.push(...group.values);
        continue;
      }
      insertGroups.push(insertGroup);
      insertValues.push(...group.values);
    }
    try {
      if (deleteGroups.length > 0) {
        await transactionManager.query(
          `delete from ${cqs}${tableName}${cqs} where ${deleteGroups.join(' or ')}`,
          deleteValues
        );
      }
      if (insertGroups.length > 0) {
        await transactionManager.query(
          `insert into ${cqs}${tableName}${cqs} (${columnNames.join(', ')}) values ${insertGroups.join(', ')}`,
          insertValues
        );
      }
    } catch (e) {
      throw this.processDBError(e);
    }
  }

  protected async processManyToManyForItems(
    entityItems: Entity[],
    relationData: RDBEntityServiceManyToManyData['relationData'],
    transactionManager: RDBEntityManager
  ): Promise<void> {
    const manyToManyRelations = this.getManyToManyRelations();
    for (const relationName in relationData) {
      await this.processManyToMany(
        {
          ...manyToManyRelations[relationName],
          currentEntityItems: entityItems,
          items: relationData[relationName]
        },
        { transactionManager }
      );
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

  protected async processUpdateInput(data: {
    dataWithoutRelations: GenericObject;
    filters: GenericObject;
    hasRelationData: boolean;
    privateOptions?: UpdatePrivateOptions;
  }): Promise<{
    dataToUpdate: Partial<Entity>;
    processedFilters: GenericObject;
  }> {
    const { dataWithoutRelations, filters, hasRelationData, privateOptions } =
      data;
    const {
      processFiltersAllowedFieldsEnabled,
      processInputAllowedFieldsEnabled
    } = privateOptions || {};
    const dataToUpdate = (await this.processObjectAllowedFields(
      dataWithoutRelations,
      {
        isEnabled: processInputAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Input
      }
    )) as Partial<Entity>;
    if (Object.keys(dataToUpdate).length === 0 && !hasRelationData) {
      throw new ApplicationError('At least one field for update is required.');
    }
    const processedFilters =
      await this.processObjectAllowedFields<GenericObject>(filters, {
        isEnabled: processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      });
    if (Object.keys(processedFilters).length === 0) {
      throw new ApplicationError(
        'At least one filter field for update is required.'
      );
    }
    return { dataToUpdate, processedFilters };
  }

  protected async save<DataToSave = unknown, ReturnData = unknown>(
    data: DataToSave,
    transactionManager?: RDBEntityManager,
    options?: { processObjectAllowedFieldsEnabled?: boolean }
  ): Promise<ReturnData> {
    const { repository } = this;
    const { processObjectAllowedFieldsEnabled } = options || {};
    const dataToSave: DataToSave | DataToSave[] =
      await this.processObjectAllowedFields<DataToSave>(data, {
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

  async transaction<Result>(
    run: (transactionManager: RDBEntityManager) => Promise<Result>
  ): Promise<Result> {
    return await this.repository.manager.transaction(run);
  }

  async update(
    data: Data['Update'],
    options: UpdateOptions,
    privateOptions?: UpdatePrivateOptions
  ): Promise<DataUpdateResult<Entity>> {
    const {
      filters,
      forceTransaction,
      returnData,
      returnOriginalItems,
      transactionManager
    } = options;
    const { withDeleted = false } = privateOptions || {};
    const {
      data: dataWithoutRelations,
      hasRelationData,
      relationData
    } = this.extractManyToManyData(data);
    if (!transactionManager && (forceTransaction || hasRelationData)) {
      return this.repository.manager.transaction((tm) => {
        return this.update(
          data,
          { ...options, transactionManager: tm },
          privateOptions
        );
      }) as Promise<DataUpdateResult<Entity>>;
    }
    const { dataToUpdate, processedFilters } = await this.processUpdateInput({
      dataWithoutRelations,
      filters,
      hasRelationData,
      privateOptions
    });
    const {
      include,
      includeParsedForFind,
      where: parsedWhere
    } = this.parseUpdateFilters(processedFilters);
    const findOptions: FindOptions = {
      filters: processedFilters,
      findAll: true,
      include: includeParsedForFind,
      transactionManager
    };
    const hasInclude = Object.keys(include).length > 0;
    const { items: foundItems, where } = await this.findItemsToUpdate({
      findOptions,
      hasInclude,
      hasRelationData,
      include,
      parsedWhere,
      returnData,
      returnOriginalItems,
      withDeleted
    });
    if (foundItems?.length === 0) {
      return {
        count: 0,
        ...(returnData ? { items: [] } : {}),
        ...(returnOriginalItems ? { originalItems: [] } : {})
      };
    }
    const items = foundItems || [];
    const updateResult = await this.executeUpdate(dataToUpdate, {
      items,
      returnData,
      transactionManager,
      where,
      withDeleted
    });
    if (hasRelationData) {
      await this.processManyToManyForItems(
        items,
        relationData,
        transactionManager!
      );
    }
    return {
      ...(returnOriginalItems ? { originalItems: foundItems } : {}),
      ...updateResult
    };
  }
}
