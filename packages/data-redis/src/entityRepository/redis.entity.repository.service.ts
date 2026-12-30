import crypto from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import {
  AppConfigDataNoSQL,
  ApplicationError,
  ConfigProviderService,
  Constants as CoreConstants,
  DataSaveOnConflict,
  GenericObject,
  getNested,
  setNested
} from '@node-c/core';

import {
  Allow,
  IsDefined,
  ValidateIf,
  ValidateNested,
  ValidatePromise,
  type ValidationOptions,
  validate
} from 'class-validator';
import ld from 'lodash';

import { Constants } from '../common/definitions/common.constants.js';
import { RedisStoreService } from '../store/redis.store.service.js';

import {
  EntityRepositoryFindContext,
  EntityRepositoryFindOptions,
  EntityRepositoryFindPrivateOptions,
  type EntitySchema,
  EntitySchemaColumnType,
  EntitySchemaColumnValidationProperty,
  EntitySchemaColumnValidationType,
  FilterItemOptions,
  GetValuesFromResultsOptions,
  PrepareOptions,
  ResolveConflictData,
  ResolveConflictResult,
  SaveOptions
} from './redis.entity.repository.definitions.js';

const DEFAULT_PER_PAGE_COUNT = 100;

@Injectable()
export class RedisEntityRepositoryService<Entity> {
  protected _columnNames: string[];
  protected _creationDateColumns: string[];
  protected _hashTagColumn?: string;
  protected _innerPrimaryKeysMap: GenericObject<boolean>;
  protected _primaryKeys: string[];
  protected _primaryKeysMap: GenericObject<boolean>;
  protected _updateDateColumns: string[];
  @Inject(CoreConstants.DATA_MODULE_NAME)
  protected _dataModuleName: string;
  @Inject(ConfigProviderService)
  protected configProvider: ConfigProviderService;
  protected readonly conflictMethods: GenericObject<
    'keepStoredItem' | 'mergeIntoStoredItem' | 'refuseConflict' | undefined
  > = {
    [DataSaveOnConflict.DoNothing]: 'keepStoredItem',
    [DataSaveOnConflict.ThrowError]: 'refuseConflict',
    [DataSaveOnConflict.Update]: 'mergeIntoStoredItem'
  };
  protected readonly uuidGenerators: Partial<
    Record<EntitySchemaColumnType, () => string>
  > = {
    [EntitySchemaColumnType.UUIDV4]: crypto.randomUUID,
    [EntitySchemaColumnType.UUIDV7]: crypto.randomUUIDv7
  };
  protected validationClass: new () => object;

  public get columnNames(): string[] {
    return this._columnNames;
  }
  protected get defaultTTL(): number | undefined {
    const { defaultTTL, settingsPerEntity } = this.configProvider.config.data[
      this._dataModuleName
    ] as AppConfigDataNoSQL;
    return settingsPerEntity?.[this.schema.name]?.ttl || defaultTTL;
  }
  public get entityName(): string {
    return this.schema.name;
  }
  public get innerPrimaryKeysMap(): GenericObject<boolean> {
    return this._innerPrimaryKeysMap;
  }
  public get primaryKeys(): string[] {
    return this._primaryKeys;
  }
  public get primaryKeysMap(): GenericObject<boolean> {
    return this._primaryKeysMap;
  }
  protected get storeDelimiter(): string {
    const { storeDelimiter } = this.configProvider.config.data[
      this._dataModuleName
    ] as AppConfigDataNoSQL;
    return storeDelimiter || Constants.DEFAULT_STORE_DELIMITER;
  }

  constructor(
    @Inject(Constants.REDIS_ENTITY_REPOSITORY_SCHEMA)
    protected schema: EntitySchema,
    protected store: RedisStoreService
  ) {
    const { columns, isArray, name: entityName } = schema;
    // registerSchema's metadata is global and breaks the validation of every decorated class, such as the DTOs
    const validationClass = { [entityName]: class {} }[entityName];
    const columnNames: string[] = [];
    const creationDateColumns: string[] = [];
    const innerPrimaryKeys: string[] = [];
    const innerPrimaryKeysMap: GenericObject<boolean> = {};
    const primaryKeys: string[] = [];
    const primaryKeysMap: GenericObject<boolean> = {};
    const updateDateColumns: string[] = [];
    let hashTagColumn: string | undefined;
    for (const columnName in columns) {
      const columnOptions = columns[columnName];
      const {
        createDate,
        isHashTag,
        isInnerPrimary,
        primary,
        primaryOrder,
        updateDate
      } = columnOptions;
      const validationProperties = columnOptions.validationProperties || [];
      columnNames.push(columnName);
      if (createDate) {
        creationDateColumns.push(columnName);
      }
      if (isHashTag) {
        if (!primary || hashTagColumn) {
          throw new ApplicationError(
            `At schema "${entityName}", column "${columnName}": only one primary key column can be the hash tag.`
          );
        }
        hashTagColumn = columnName;
      }
      if (updateDate) {
        updateDateColumns.push(columnName);
      }
      if (primary) {
        if (typeof primaryOrder === 'undefined') {
          throw new ApplicationError(
            `At schema "${entityName}", column "${columnName}": the field "primaryOrder" is required for primary key columns.`
          );
        }
        primaryKeys.push(columnName);
        primaryKeysMap[columnName] = true;
      } else if (isInnerPrimary) {
        innerPrimaryKeys.push(columnName);
        innerPrimaryKeysMap[columnName] = true;
      }
      for (const validationItem of validationProperties) {
        RedisEntityRepositoryService.getValidationDecorator(
          entityName,
          columnName,
          validationItem
        )(validationClass.prototype, columnName);
      }
    }
    if (isArray && innerPrimaryKeys.length === 0) {
      throw new ApplicationError(
        `At schema "${entityName}": isArray schemas require at least one isInnerPrimary column.`
      );
    }
    this._columnNames = columnNames;
    this._creationDateColumns = creationDateColumns;
    this._hashTagColumn = hashTagColumn;
    this._innerPrimaryKeysMap = innerPrimaryKeysMap;
    this._primaryKeys = primaryKeys.sort(
      (columnName0, columnName1) =>
        columns[columnName0].primaryOrder! - columns[columnName1].primaryOrder!
    );
    this._primaryKeysMap = primaryKeysMap;
    this._updateDateColumns = updateDateColumns;
    this.validationClass = validationClass;
  }

  protected async deleteInnerItems(
    itemsToDeleteByHandle: Map<string, Partial<Entity>[]>,
    transactionId?: string
  ): Promise<void> {
    const { schema, store } = this;
    const { name: entityName, nestedObjectContainerPath } = schema;
    const nestedFieldOptions = { removeNestedFieldEscapeSign: true };
    const handlesToDelete: string[] = [];
    for (const handleEntry of itemsToDeleteByHandle) {
      const [handle, itemsToDelete] = handleEntry;
      const storedValue = await store.get<unknown>(handle, {
        parseToJSON: true,
        transactionId
      });
      if (!storedValue) {
        continue;
      }
      if (!nestedObjectContainerPath) {
        if (!Array.isArray(storedValue)) {
          throw new ApplicationError(
            `[RedisEntityRepositoryService${entityName}][Delete Error]: The value at the root isn't an array.`
          );
        }
        const remainingItems = this.removeInnerItems(
          storedValue,
          itemsToDelete
        );
        if (remainingItems.length === 0) {
          handlesToDelete.push(handle);
          continue;
        }
        await store.set(handle, remainingItems, {
          keepTTL: true,
          transactionId
        });
        continue;
      }
      const { paths, values } = getNested<GenericObject<unknown>[]>(
        storedValue,
        nestedObjectContainerPath,
        nestedFieldOptions
      );
      for (let i = 0; i < values.length; i++) {
        const innerItems = values[i];
        if (!Array.isArray(innerItems)) {
          throw new ApplicationError(
            `[RedisEntityRepositoryService${entityName}][Delete Error]: The value at ${paths[i]} isn't an array.`
          );
        }
        setNested(
          storedValue,
          paths[i],
          this.removeInnerItems(innerItems, itemsToDelete),
          nestedFieldOptions
        );
      }
      await store.set(handle, storedValue, { keepTTL: true, transactionId });
    }
    if (handlesToDelete.length > 0) {
      await store.delete(handlesToDelete, { transactionId });
    }
  }

  protected filterItem<Item>(
    item: Item,
    filters: GenericObject<unknown>,
    options?: FilterItemOptions
  ): boolean {
    if (typeof item === 'undefined' || item === null) {
      return false;
    }
    const { keysToCheck, keysToSkip, skippableKeysToForceCheck } =
      options || {};
    const keys = Object.keys(keysToCheck || filters);
    let filterResult = true;
    for (const key of keys) {
      if (keysToSkip?.[key] && !skippableKeysToForceCheck?.[key]) {
        continue;
      }
      const filterValue = filters[key];
      const itemValue = (item as GenericObject<unknown>)[key];
      if (Array.isArray(filterValue)) {
        /*
         * query string filters arrive as strings, while the stored values keep their types,
         * so compare them as strings - the same way SQL databases coerce the values
         */
        let hasMatch = false;
        for (const i in filterValue) {
          if (`${filterValue[i]}` === `${String(itemValue)}`) {
            hasMatch = true;
            break;
          }
        }
        if (!hasMatch) {
          filterResult = false;
          break;
        }
        continue;
      }
      if (`${String(filterValue)}` !== `${String(itemValue)}`) {
        filterResult = false;
        break;
      }
    }
    return filterResult;
  }

  async find<ResultItem extends Entity | string = Entity>(
    options: EntityRepositoryFindOptions,
    privateOptions?: EntityRepositoryFindPrivateOptions
  ): Promise<{ items: ResultItem[]; more: boolean }> {
    const { primaryKeys, schema, storeDelimiter } = this;
    const { name: entityName } = schema;
    const {
      filters,
      findAll,
      individualSearch,
      withValues: optWithValues
    } = options;
    const { requirePrimaryKeys } = privateOptions || {};
    const { defaultIndividualSearchEnabled, settingsPerEntity } = this
      .configProvider.config.data[this._dataModuleName] as AppConfigDataNoSQL;
    const entityDefaultIndividualSearchEnabled =
      settingsPerEntity?.[entityName]?.defaultIndividualSearchEnabled;
    const individualSearchEnabled = Boolean(
      individualSearch ??
      entityDefaultIndividualSearchEnabled ??
      defaultIndividualSearchEnabled
    );
    const primaryKeyFiltersToForceCheck: GenericObject<boolean> = {};
    const storeEntityKeys: string[] = [];
    let hasNonPrimaryKeyFilters = false;
    let primaryKeyFiltersCount = 0;
    if (filters && Object.keys(filters).length > 0) {
      // set up the construction of the store keys by primary keys
      storeEntityKeys.push('');
      primaryKeys.forEach((field) => {
        const value = filters[field];
        // the primary key values are UUID strings or integers
        if (
          (typeof value === 'string' && value.length > 0) ||
          typeof value === 'number'
        ) {
          primaryKeyFiltersCount++;
          storeEntityKeys.forEach((_key, keyIndex) => {
            storeEntityKeys[keyIndex] +=
              `${storeDelimiter}${this.getStoreEntityKeyPart(field, value)}`;
          });
          return;
        }
        if (Array.isArray(value)) {
          const finalValues: (string | number)[] = [];
          value.forEach((valueItem) => {
            if (
              (typeof valueItem === 'string' && valueItem.length === 0) ||
              (typeof valueItem !== 'string' && typeof valueItem !== 'number')
            ) {
              return;
            }
            finalValues.push(valueItem);
          });
          if (finalValues.length > 0 && individualSearchEnabled) {
            if (storeEntityKeys.length <= 1) {
              const baseStoreEntityKey = storeEntityKeys[0] || '';
              primaryKeyFiltersCount++;
              finalValues.forEach((finalValue, finalValueIndex) => {
                const fullFinalValue = `${baseStoreEntityKey}${storeDelimiter}${this.getStoreEntityKeyPart(field, finalValue)}`;
                if (typeof storeEntityKeys[finalValueIndex] === 'undefined') {
                  storeEntityKeys.push(fullFinalValue);
                  return;
                }
                storeEntityKeys[finalValueIndex] = fullFinalValue;
              });
              return;
            }
          } else {
            hasNonPrimaryKeyFilters = true;
            primaryKeyFiltersToForceCheck[field] = true;
            storeEntityKeys[0] += `${storeDelimiter}*`;
            return;
          }
        }
        if (requirePrimaryKeys) {
          throw new ApplicationError(
            `[RedisEntityRepositoryService${entityName}][Find Error]: ` +
              `The primary key field ${field} is required when requirePrimaryKeys is set to true.`
          );
        }
        if (individualSearchEnabled) {
          throw new ApplicationError(
            `[RedisEntityRepositoryService${entityName}][Find Error]: ` +
              `The primary key field ${field} is required when individualSearchEnabled ` +
              'is set to true.'
          );
        }
        storeEntityKeys[0] += `${storeDelimiter}*`;
      });
      // oxlint-disable-next-line typescript/no-unnecessary-condition - False positive
      if (!hasNonPrimaryKeyFilters) {
        hasNonPrimaryKeyFilters =
          primaryKeyFiltersCount < Object.keys(filters).length;
      }
    } else if (!findAll) {
      throw new ApplicationError(
        `[RedisEntityRepositoryService${entityName}][Error]: ` +
          'Either filters or findAll is required when calling the find method.'
      );
    }
    // the values are still read when the filters, the arrays or the nested containers need them
    const withValues =
      optWithValues !== false ||
      hasNonPrimaryKeyFilters ||
      Boolean(schema.isArray) ||
      Boolean(schema.nestedObjectContainerPath);
    const context: EntityRepositoryFindContext = {
      filters,
      hasNonPrimaryKeyFilters,
      individualSearchEnabled,
      primaryKeyFiltersCount,
      primaryKeyFiltersToForceCheck,
      storeEntityKeys,
      withValues
    };
    if (findAll) {
      return {
        items: await this.findAllItems<ResultItem>(context),
        more: false
      };
    }
    return this.findPage<ResultItem>(context, options);
  }

  /*
   * findAll logic:
   * if doing an inidividual search, go through the store keys one by one; all PKs are required;
   * if doing a wildcard search, iterate a cursor through the whole database until returned to the start
   */
  protected async findAllItems<ResultItem extends Entity | string>(
    context: EntityRepositoryFindContext
  ): Promise<ResultItem[]> {
    const { primaryKeys, schema, store, storeDelimiter } = this;
    const { name: entityName, storeKey: entityStoreKey } = schema;
    const {
      filters,
      hasNonPrimaryKeyFilters,
      individualSearchEnabled,
      primaryKeyFiltersCount,
      primaryKeyFiltersToForceCheck,
      storeEntityKeys,
      withValues
    } = context;
    if (
      individualSearchEnabled &&
      !primaryKeyFiltersCount &&
      primaryKeys.length > 0
    ) {
      throw new ApplicationError(
        `[RedisEntityRepositoryService${entityName}][Error]: ` +
          'Primary key filters are required when findAll and individualSearchEnabled ' +
          'are enabled in the find method.'
      );
    }
    let initialResults: ResultItem[] = [];
    // get the base results
    if (individualSearchEnabled) {
      initialResults = (await Promise.all(
        storeEntityKeys.map((key) =>
          store.get(`${entityStoreKey}${key}`, { parseToJSON: true })
        )
      )) as ResultItem[];
    } else {
      const scanData = await store.scan(
        `${entityStoreKey}${storeEntityKeys[0] || `${storeDelimiter}*`}`,
        {
          parseToJSON: true,
          scanAll: true,
          withValues
        }
      );
      initialResults = scanData.values as ResultItem[];
    }
    // filter the base results by inner keys, as well as retrieve items from arrays and nested items
    return this.getValuesFromResults(initialResults, {
      filters,
      hasNonPrimaryKeyFilters,
      primaryKeyFiltersToForceCheck
    }).resultItems;
  }

  /*
   * non-findAll logic:
   * if doing an inidividual search, go through the store keys one by one; all PKs are required;
   * if doing a wildcard search, iterate a cursor through the whole database until the pagination end is reached;
   */
  protected async findPage<ResultItem extends Entity | string>(
    context: EntityRepositoryFindContext,
    pagination: { page?: number; perPage?: number }
  ): Promise<{ items: ResultItem[]; more: boolean }> {
    const { schema, store } = this;
    const { storeKey: entityStoreKey } = schema;
    const {
      filters,
      hasNonPrimaryKeyFilters,
      individualSearchEnabled,
      primaryKeyFiltersToForceCheck,
      storeEntityKeys,
      withValues
    } = context;
    const { page, perPage } = pagination;
    // for non-individual search, we'll only have the first key anyway
    const [storeEntityKey] = storeEntityKeys;
    const count: number = perPage || DEFAULT_PER_PAGE_COUNT;
    const offset = (page ? page - 1 : 0) * count;
    const limit = offset + count + 1;
    const getValuesFromResultsOptions = {
      filters,
      hasNonPrimaryKeyFilters,
      primaryKeyFiltersToForceCheck
    };
    let results: ResultItem[] = [];
    if (individualSearchEnabled) {
      let keyIndex = 0;
      while (results.length < limit && keyIndex < storeEntityKeys.length) {
        const iterationLimit = Math.min(
          keyIndex + limit - results.length,
          storeEntityKeys.length
        );
        const iterationPromises: Promise<ResultItem>[] = [];
        for (let i = keyIndex; i < iterationLimit; i++) {
          iterationPromises.push(
            store.get(`${entityStoreKey}${storeEntityKeys[i]}`, {
              parseToJSON: true
            })
          );
        }
        keyIndex = iterationLimit;
        results = results.concat(
          this.getValuesFromResults(
            await Promise.all(iterationPromises),
            getValuesFromResultsOptions
          ).resultItems
        );
      }
    } else {
      let cursor = 0;
      let nodeIndex = 0;
      do {
        const scanData = await store.scan<ResultItem[]>(
          `${entityStoreKey}${storeEntityKey}`,
          {
            count,
            cursor,
            nodeIndex,
            parseToJSON: true,
            scanAll: false,
            withValues
          }
        );
        cursor = scanData.cursor;
        nodeIndex = scanData.nodeIndex;
        results = results.concat(
          this.getValuesFromResults(
            scanData.values,
            getValuesFromResultsOptions
          ).resultItems
        );
      } while (cursor !== 0 && results.length < limit);
    }
    return {
      items: results.slice(offset, offset + count),
      more: results.length > offset + count
    };
  }

  // a string, since an invalid value can come from the options
  protected getConflictMethod(
    onConflict: string = DataSaveOnConflict.ThrowError
  ): 'keepStoredItem' | 'mergeIntoStoredItem' | 'refuseConflict' {
    const conflictMethod = this.conflictMethods[onConflict];
    if (!conflictMethod) {
      throw new ApplicationError(
        `[RedisEntityRepositoryService${this.schema.name}][Execution Error]: ` +
          `Invalid value "${onConflict}" provided for onConflict.`
      );
    }
    return conflictMethod;
  }

  protected getIncrementKey(columnName: string): string {
    const { schema, storeDelimiter } = this;
    return `increment${storeDelimiter}${schema.storeKey}${storeDelimiter}${columnName}`;
  }

  protected getStoreEntityKeyPart(
    columnName: string,
    value: number | string
  ): string {
    return columnName === this._hashTagColumn ? `{${value}}` : `${value}`;
  }

  protected static getValidationDecorator(
    entityName: string,
    columnName: string,
    validationItem: EntitySchemaColumnValidationProperty
  ): PropertyDecorator {
    const { always, constraints, each, groups, message, type } = validationItem;
    const options: ValidationOptions = {
      always,
      each,
      groups,
      ...(typeof message === 'string' ? { message } : {})
    };
    const condition = constraints?.[0];
    if (type === EntitySchemaColumnValidationType.ConditionalValidation) {
      if (typeof condition !== 'function') {
        throw new ApplicationError(
          `At schema "${entityName}", column "${columnName}": the first constraint of a conditional validation must be its condition function.`
        );
      }
      return ValidateIf(condition, options);
    }
    if (type === EntitySchemaColumnValidationType.IsDefined) {
      return IsDefined(options);
    }
    if (type === EntitySchemaColumnValidationType.NestedValidation) {
      return ValidateNested(options);
    }
    if (type === EntitySchemaColumnValidationType.PromiseValidation) {
      return ValidatePromise(options);
    }
    // oxlint-disable-next-line typescript/no-unnecessary-condition
    if (type === EntitySchemaColumnValidationType.WhitelistValidation) {
      return Allow(options);
    }
    throw new ApplicationError(
      // oxlint-disable-next-line typescript/restrict-template-expressions
      `At schema "${entityName}", column "${columnName}": invalid validation type ${type}.`
    );
  }

  protected getValuesFromResults<ResultItem>(
    inputData: ResultItem[],
    options?: GetValuesFromResultsOptions
  ): { resultItems: ResultItem[] } {
    const { primaryKeysMap, schema } = this;
    const { isArray, nestedObjectContainerPath } = schema;
    const { filters, hasNonPrimaryKeyFilters, primaryKeyFiltersToForceCheck } =
      options || {};
    const filteredResults: ResultItem[] = [];
    let initialResults = [...inputData];
    if (nestedObjectContainerPath) {
      const containerValues: unknown[] = [];
      for (const item of initialResults) {
        if (item && typeof item === 'object' && !(item instanceof Date)) {
          containerValues.push(
            ...getNested(item, nestedObjectContainerPath, {
              removeNestedFieldEscapeSign: true
            }).values
          );
          continue;
        }
        containerValues.push(item);
      }
      initialResults = containerValues as ResultItem[];
    }
    if (isArray) {
      initialResults = initialResults.flat() as ResultItem[];
    }
    if (hasNonPrimaryKeyFilters && filters) {
      // filter by the results' object data
      initialResults.forEach((resultItem) => {
        const filtered = this.filterItem<ResultItem>(resultItem, filters, {
          keysToSkip: primaryKeysMap,
          skippableKeysToForceCheck: primaryKeyFiltersToForceCheck
        });
        if (filtered) {
          filteredResults.push(resultItem);
        }
      });
    } else {
      initialResults.forEach((resultItem) => {
        if (typeof resultItem !== 'undefined' && resultItem !== null) {
          filteredResults.push(resultItem);
        }
      });
    }
    return { resultItems: filteredResults };
  }

  // the primary key values are UUID strings or integers
  protected isPrimaryKeyValue(value: unknown): value is number | string {
    return (
      (typeof value === 'string' && value.length > 0) ||
      typeof value === 'number'
    );
  }

  protected keepStoredItem(data: ResolveConflictData): ResolveConflictResult {
    return { changed: false, item: data.storedItem };
  }

  protected mergeIntoStoredItem(
    data: ResolveConflictData
  ): ResolveConflictResult {
    const { item, storedItem } = data;
    const storedCreationDates: GenericObject = {};
    for (const columnName of this._creationDateColumns) {
      if (typeof storedItem[columnName] !== 'undefined') {
        storedCreationDates[columnName] = storedItem[columnName];
      }
    }
    return {
      changed: true,
      item: ld.merge({}, storedItem, item, storedCreationDates)
    };
  }

  protected async prepare(
    data: Partial<Entity>,
    options: PrepareOptions
  ): Promise<{ changed: boolean; data: Entity; storeEntityKey: string }> {
    const { schema, store, storeDelimiter } = this;
    const {
      checkConflicts,
      generatePrimaryKeys,
      onConflict,
      transactionId,
      validate: optValidate
    } = options;
    let preparedData = ld.cloneDeep(data) as GenericObject;
    /*
     * set up the construction of the store keys by primary keys
     * additionally, perform the generation of primary keys, if doing a create opearation
     */
    const { allPKValuesExist, generatedValues, storeEntityKey } =
      await this.preparePrimaryKeys(preparedData, generatePrimaryKeys);
    Object.assign(preparedData, generatedValues);
    const now = new Date();
    for (const columnName of this._creationDateColumns) {
      if (typeof preparedData[columnName] === 'undefined') {
        preparedData[columnName] = now;
      }
    }
    // an update merges the stored item into its data first, so the stored update date must be replaced
    for (const columnName of this._updateDateColumns) {
      preparedData[columnName] = now;
    }
    if (optValidate) {
      preparedData = await this.validateItem(preparedData);
    }
    const storedItem =
      checkConflicts && allPKValuesExist
        ? await store.get<GenericObject | null>(
            `${schema.storeKey}${storeDelimiter}${storeEntityKey}`,
            { parseToJSON: true, transactionId }
          )
        : null;
    let changed = true;
    if (storedItem) {
      const conflictMethod = this.getConflictMethod(onConflict);
      ({ changed, item: preparedData } = this[conflictMethod]({
        conflictDescription: `An entry already exists for key ${storeEntityKey}.`,
        item: preparedData,
        storedItem
      }));
    }
    return { changed, data: preparedData as Entity, storeEntityKey };
  }

  protected async preparePrimaryKeys(
    sourceData: GenericObject,
    generatePrimaryKeys?: boolean
  ): Promise<{
    allPKValuesExist: boolean;
    generatedValues: GenericObject;
    storeEntityKey: string;
  }> {
    const { primaryKeys, schema, store, storeDelimiter } = this;
    const { columns, isArray, name: entityName } = schema;
    const generatedValues: GenericObject = {};
    const storeEntityKeyParts: string[] = [];
    let allPKValuesExist = true;
    for (const columnName of primaryKeys) {
      const { generated, type } = columns[columnName];
      const value = sourceData[columnName];
      const valueExists = this.isPrimaryKeyValue(value);
      if (!generated) {
        if (!valueExists) {
          throw new ApplicationError(
            `[RedisEntityRepositoryService${entityName}][Validation Error]: ` +
              `A value is required for non-generated PK column ${columnName}`
          );
        }
        storeEntityKeyParts.push(this.getStoreEntityKeyPart(columnName, value));
        continue;
      }
      if (valueExists) {
        storeEntityKeyParts.push(this.getStoreEntityKeyPart(columnName, value));
        // update the current max value in the index
        if (type === EntitySchemaColumnType.Integer) {
          await this.syncIncrementIndex(columnName, value);
        }
        continue;
      }
      allPKValuesExist = false;
      if (!generatePrimaryKeys || isArray) {
        throw new ApplicationError(
          `[RedisEntityRepositoryService${entityName}][Validation Error]: ` +
            `A value is required for generated PK column ${columnName} when the generatePrimaryKeys is set to false ` +
            'or isArray is set to true.'
        );
      }
      let newValue: number | string;
      if (type === EntitySchemaColumnType.Integer) {
        newValue = await store.increment(this.getIncrementKey(columnName));
      } else {
        const generateUUID = type && this.uuidGenerators[type];
        if (!generateUUID) {
          throw new ApplicationError(
            `[RedisEntityRepositoryService${entityName}][Validation Error]: ` +
              `Unrecognized type "${type}" for PK column ${columnName}`
          );
        }
        const uuid = generateUUID();
        newValue = storeDelimiter === '-' ? uuid.replace(/-/gu, '_') : uuid;
      }
      generatedValues[columnName] = newValue;
      storeEntityKeyParts.push(
        this.getStoreEntityKeyPart(columnName, newValue)
      );
    }
    return {
      allPKValuesExist,
      generatedValues,
      storeEntityKey: storeEntityKeyParts.join(storeDelimiter)
    };
  }

  protected refuseConflict(data: ResolveConflictData): never {
    throw new ApplicationError(
      `[RedisEntityRepositoryService${this.schema.name}][Unique Error]: ${data.conflictDescription}`
    );
  }

  protected removeInnerItems(
    innerItems: GenericObject<unknown>[],
    itemsToRemove: Partial<Entity>[]
  ): GenericObject<unknown>[] {
    const { innerPrimaryKeysMap } = this;
    const remainingItems: GenericObject<unknown>[] = [];
    for (const innerItem of innerItems) {
      let matches = false;
      for (const itemToRemove of itemsToRemove) {
        if (
          this.filterItem(itemToRemove, innerItem, {
            keysToCheck: innerPrimaryKeysMap
          })
        ) {
          matches = true;
          break;
        }
      }
      if (!matches) {
        remainingItems.push(innerItem);
      }
    }
    return remainingItems;
  }

  async save<ResultItem extends Entity | string = Entity>(
    data: Partial<Entity> | Partial<Entity>[],
    options?: SaveOptions
  ): Promise<ResultItem[]> {
    const { defaultTTL, schema, store, storeDelimiter } = this;
    const { isArray, storeKey: entityStoreKey } = schema;
    const actualOptions = options || ({} as SaveOptions);
    const {
      delete: optDelete,
      generatePrimaryKeys,
      onConflict = DataSaveOnConflict.ThrowError,
      transactionId,
      ttl,
      validate: performValidation
    } = actualOptions;
    const actualData = Array.isArray(data) ? data : [data];
    if (optDelete) {
      const prepareOptions: PrepareOptions = {
        checkConflicts: false,
        generatePrimaryKeys: false,
        validate: false
      };
      const deleteKeys: string[] = [];
      const itemsToDeleteByKey = new Map<string, Partial<Entity>[]>();
      for (const item of actualData) {
        const key = `${entityStoreKey}${storeDelimiter}${(await this.prepare(item, prepareOptions)).storeEntityKey}`;
        const keyItems = itemsToDeleteByKey.get(key) || [];
        keyItems.push(item);
        itemsToDeleteByKey.set(key, keyItems);
        deleteKeys.push(key);
      }
      if (deleteKeys.length === 0) {
        return [];
      }
      if (isArray) {
        await this.deleteInnerItems(itemsToDeleteByKey, transactionId);
      } else {
        await store.delete(deleteKeys, { transactionId });
      }
      return deleteKeys as ResultItem[];
    }
    if (isArray) {
      return (await this.saveInnerItems(
        actualData,
        actualOptions
      )) as ResultItem[];
    }
    const prepareOptions: PrepareOptions = {
      checkConflicts: true,
      generatePrimaryKeys,
      onConflict,
      transactionId,
      validate: performValidation
    };
    const results: Entity[] = [];
    for (const item of actualData) {
      const {
        changed,
        data: validatedEntity,
        storeEntityKey
      } = await this.prepare(item, prepareOptions);
      if (!changed) {
        continue;
      }
      const handle = `${entityStoreKey}${storeDelimiter}${storeEntityKey}`;
      const isSet = await store.set(handle, validatedEntity, {
        onConflict,
        transactionId,
        ttl: ttl || defaultTTL
      });
      if (isSet) {
        results.push(validatedEntity);
        continue;
      }
      // another save stored the entry after the conflict check
      if (onConflict === DataSaveOnConflict.ThrowError) {
        throw new ApplicationError(
          `[RedisEntityRepositoryService${schema.name}][Unique Error]: An entry already exists for key ${storeEntityKey}.`
        );
      }
    }
    return results as ResultItem[];
  }

  protected saveInnerItem(
    storedValue: unknown,
    item: Entity,
    onConflict?: DataSaveOnConflict
  ): unknown {
    const { innerPrimaryKeysMap, schema } = this;
    const { name: entityName, nestedObjectContainerPath } = schema;
    const nestedFieldOptions = { removeNestedFieldEscapeSign: true };
    let paths = [''];
    let values: unknown[] = [storedValue];
    if (nestedObjectContainerPath) {
      ({ paths, values } = getNested(
        storedValue,
        nestedObjectContainerPath,
        nestedFieldOptions
      ));
    }
    const newItemPaths: string[] = [];
    for (let i = 0; i < values.length; i++) {
      const innerItems = values[i];
      const innerItemsLocation = paths[i] || 'the root';
      const pathPrefix = paths[i] ? `${paths[i]}.` : '';
      if (!Array.isArray(innerItems)) {
        throw new ApplicationError(
          `[RedisEntityRepositoryService${entityName}][Save Error]: The value at ${innerItemsLocation} isn't an array.`
        );
      }
      for (let j = 0; j < innerItems.length; j++) {
        const innerItem = innerItems[j];
        if (
          !this.filterItem(item, innerItem, {
            keysToCheck: innerPrimaryKeysMap
          })
        ) {
          continue;
        }
        const conflictMethod = this.getConflictMethod(onConflict);
        const { changed, item: resolvedItem } = this[conflictMethod]({
          conflictDescription: `An inner item with the same inner primary keys already exists at ${innerItemsLocation}.`,
          item,
          storedItem: innerItem
        });
        if (!changed) {
          return undefined;
        }
        setNested(
          storedValue,
          `${pathPrefix}${j}`,
          resolvedItem,
          nestedFieldOptions
        );
        return resolvedItem;
      }
      newItemPaths.push(`${pathPrefix}${innerItems.length}`);
    }
    if (newItemPaths.length > 1) {
      throw new ApplicationError(
        `[RedisEntityRepositoryService${entityName}][Save Error]: The item can't be created, since the nested object container path matches ${newItemPaths.length} arrays.`
      );
    }
    if (newItemPaths.length === 1) {
      setNested(storedValue, newItemPaths[0], item, nestedFieldOptions);
      return item;
    }
    if (
      !nestedObjectContainerPath ||
      !setNested(
        storedValue,
        nestedObjectContainerPath,
        [item],
        nestedFieldOptions
      )
    ) {
      throw new ApplicationError(
        `[RedisEntityRepositoryService${entityName}][Save Error]: The inner item array at ${nestedObjectContainerPath} can't be created.`
      );
    }
    return item;
  }

  protected async saveInnerItems(
    items: Partial<Entity>[],
    options: SaveOptions
  ): Promise<unknown[]> {
    const { defaultTTL, schema, store, storeDelimiter } = this;
    const { nestedObjectContainerPath, storeKey: entityStoreKey } = schema;
    const { onConflict, transactionId, ttl, validate } = options;
    const prepareOptions: PrepareOptions = {
      checkConflicts: false,
      generatePrimaryKeys: false,
      validate
    };
    const itemsByHandle = new Map<string, Entity[]>();
    for (const item of items) {
      const { data: preparedItem, storeEntityKey } = await this.prepare(
        item,
        prepareOptions
      );
      const handle = `${entityStoreKey}${storeDelimiter}${storeEntityKey}`;
      const handleItems = itemsByHandle.get(handle) || [];
      handleItems.push(preparedItem);
      itemsByHandle.set(handle, handleItems);
    }
    const savedItems: unknown[] = [];
    for (const handleEntry of itemsByHandle) {
      const [handle, handleItems] = handleEntry;
      const storedValue = await store.get<unknown>(handle, {
        parseToJSON: true,
        transactionId
      });
      const valueToSave = storedValue || (nestedObjectContainerPath ? {} : []);
      for (const item of handleItems) {
        const savedItem = this.saveInnerItem(valueToSave, item, onConflict);
        if (typeof savedItem !== 'undefined') {
          savedItems.push(savedItem);
        }
      }
      await store.set(handle, valueToSave, {
        transactionId,
        ttl: ttl || defaultTTL
      });
    }
    return savedItems;
  }

  protected async syncIncrementIndex(
    columnName: string,
    value: number | string
  ): Promise<void> {
    const { store } = this;
    const incrementKey = this.getIncrementKey(columnName);
    const currentMaxValue =
      (await store.get<number>(incrementKey, {
        parseToJSON: true
      })) || 0;
    if (currentMaxValue < Number(value)) {
      await store.set(incrementKey, value);
    }
  }

  async transaction<Result>(
    run: (transactionId: string) => Promise<Result>
  ): Promise<Result> {
    return await this.store.transaction(run);
  }

  protected async validateItem(
    itemToValidate: GenericObject
  ): Promise<GenericObject> {
    const { columns, name: entityName } = this.schema;
    const { settingsPerEntity, validationSettings } = this.configProvider.config
      .data[this._dataModuleName] as AppConfigDataNoSQL;
    const {
      forbidUnknownValues,
      throwErrorOnExtraProperies,
      whitelistProperties
    } =
      settingsPerEntity?.[entityName]?.validationSettings ||
      validationSettings ||
      {};
    // class-validator's whitelisting would also reject the fields of the nested objects
    const extraProperties: string[] = [];
    for (const key in itemToValidate) {
      if (!Object.hasOwn(columns, key)) {
        extraProperties.push(key);
      }
    }
    if (throwErrorOnExtraProperies && extraProperties.length > 0) {
      throw new ApplicationError(
        `[RedisEntityRepositoryService${entityName}][Validation Error]: The properties ${extraProperties.join(', ')} aren't columns of the schema.`
      );
    }
    const instance = Object.assign(
      new this.validationClass(),
      whitelistProperties
        ? ld.omit(itemToValidate, extraProperties)
        : itemToValidate
    );
    const validationErrors = await validate(instance, {
      forbidUnknownValues
    });
    if (validationErrors.length > 0) {
      let validationErrorMessages = '';
      for (const validationError of validationErrors) {
        validationErrorMessages += validationError.toString(
          false,
          false,
          '',
          true
        );
      }
      throw new ApplicationError(
        `[RedisEntityRepositoryService${entityName}][Validation Error]: ${validationErrorMessages}`
      );
    }
    return { ...instance };
  }
}
