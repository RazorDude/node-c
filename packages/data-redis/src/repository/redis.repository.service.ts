import { Inject, Injectable } from '@nestjs/common';

import {
  AppConfigCommonDataNoSQLValidationSettings,
  AppConfigDataNoSQL,
  ApplicationError,
  ConfigProviderService,
  Constants as CoreConstants,
  GenericObject,
  LoggerService,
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
import { v4 as uuid } from 'uuid';

import { Constants } from '../common/definitions/common.constants.js';
import { RedisStoreService } from '../store/redis.store.service.js';

import {
  type EntitySchema,
  EntitySchemaColumnType,
  EntitySchemaColumnValidationProperty,
  EntitySchemaColumnValidationType,
  FilterItemOptions,
  GetValuesFromResultsOptions,
  PrepareOptions,
  RepositoryFindContext,
  RepositoryFindOptions,
  RepositoryFindPrivateOptions,
  SaveOptions,
  SaveOptionsOnConflict
} from './redis.repository.definitions.js';

const DEFAULT_PER_PAGE_COUNT = 100;

// TODO: support "paranoid" mode
// TODO: support complex filtering, not just equality
// TODO: support indexing
@Injectable()
export class RedisRepositoryService<Entity> {
  protected _columnNames: string[];
  protected _innerPrimaryKeys: string[];
  protected _innerPrimaryKeysMap: GenericObject<boolean>;
  protected _primaryKeys: string[];
  protected _primaryKeysMap: GenericObject<boolean>;
  protected defaultTTL?: number;
  protected defaultIndividualSearchEnabled: boolean;
  protected experimentalDeletionEnabled = false;
  protected storeDelimiter: string;
  protected validationClass: new () => object;
  protected validationSettings: AppConfigCommonDataNoSQLValidationSettings;

  public get columnNames(): string[] {
    return this._columnNames;
  }
  public get dataModuleName(): string {
    return this._dataModuleName;
  }
  public get entityName(): string {
    return this.schema.name;
  }
  public get innerPrimaryKeys(): string[] {
    return this._innerPrimaryKeys;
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

  // oxlint-disable-next-line eslint/max-params -- DI in constructor.
  constructor(
    protected configProvider: ConfigProviderService,
    @Inject(CoreConstants.DATA_MODULE_NAME)
    protected _dataModuleName: string,
    protected logger: LoggerService,
    @Inject(Constants.REDIS_REPOSITORY_SCHEMA)
    protected schema: EntitySchema,
    protected store: RedisStoreService
  ) {
    const {
      defaultIndividualSearchEnabled,
      defaultTTL,
      storeDelimiter,
      settingsPerEntity,
      validationSettings
    } = configProvider.config.data[_dataModuleName] as AppConfigDataNoSQL;
    const { columns, name: entityName } = schema;
    const settingsForEntity = settingsPerEntity?.[entityName] || {};
    const columnNames: string[] = [];
    const innerPrimaryKeys: string[] = [];
    const innerPrimaryKeysMap: GenericObject<boolean> = {};
    const primaryKeys: string[] = [];
    const primaryKeysMap: GenericObject<boolean> = {};
    // registerSchema's metadata is global and breaks the validation of every decorated class, such as the DTOs
    const validationClass = { [entityName]: class {} }[entityName];
    for (const columnName in columns) {
      const columnOptions = columns[columnName];
      const { isInnerPrimary, primary, primaryOrder } = columnOptions;
      const validationProperties = columnOptions.validationProperties || [];
      columnNames.push(columnName);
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
        RedisRepositoryService.getValidationDecorator(
          entityName,
          columnName,
          validationItem
        )(validationClass.prototype, columnName);
      }
    }
    this._columnNames = columnNames;
    this._innerPrimaryKeys = innerPrimaryKeys;
    this._innerPrimaryKeysMap = innerPrimaryKeysMap;
    this._primaryKeys = primaryKeys.sort(
      (columnName0, columnName1) =>
        columns[columnName0].primaryOrder! - columns[columnName1].primaryOrder!
    );
    this._primaryKeysMap = primaryKeysMap;
    this.defaultTTL = settingsForEntity.ttl || defaultTTL;
    const entityDefaultIndividualSearchEnabled =
      settingsForEntity.defaultIndividualSearchEnabled;
    if (typeof entityDefaultIndividualSearchEnabled !== 'undefined') {
      this.defaultIndividualSearchEnabled =
        entityDefaultIndividualSearchEnabled;
    } else if (typeof defaultIndividualSearchEnabled === 'undefined') {
      this.defaultIndividualSearchEnabled = false;
    } else {
      this.defaultIndividualSearchEnabled = defaultIndividualSearchEnabled;
    }
    this.storeDelimiter = storeDelimiter || Constants.DEFAULT_STORE_DELIMITER;
    this.validationClass = validationClass;
    this.validationSettings =
      settingsForEntity.validationSettings || validationSettings || {};
  }

  protected filterItem<Item>(
    item: Item,
    filters: GenericObject<unknown>,
    options?: FilterItemOptions
  ): boolean {
    if (typeof item === 'undefined' || item === null) {
      return false;
    }
    const { keysToSkip, skippableKeysToForceCheck } = options || {};
    let filterResult = true;
    for (const key in filters) {
      if (keysToSkip?.[key] && !skippableKeysToForceCheck?.[key]) {
        continue;
      }
      const filterValue = filters[key];
      const itemValue = (item as GenericObject<unknown>)[key];
      if (Array.isArray(filterValue)) {
        // query string filters arrive as strings, while the stored values keep their types,
        // so compare them as strings - the same way SQL databases coerce the values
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
      // TODO: filter operators
      if (`${String(filterValue)}` !== `${String(itemValue)}`) {
        filterResult = false;
        break;
      }
    }
    return filterResult;
  }

  async find<ResultItem extends Entity | string = Entity>(
    options: RepositoryFindOptions,
    privateOptions?: RepositoryFindPrivateOptions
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
    const individualSearchEnabled =
      typeof individualSearch === 'undefined'
        ? this.defaultIndividualSearchEnabled
        : individualSearch;
    const primaryKeyFiltersToForceCheck: GenericObject<boolean> = {};
    const storeEntityKeys: string[] = [];
    const withValues = Boolean(
      typeof optWithValues === 'undefined' || optWithValues === true
    );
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
            storeEntityKeys[keyIndex] += `${storeDelimiter}${value}`;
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
          if (finalValues.length > 0) {
            // TODO: this will only work if the previous keys haven't been arrays
            if (individualSearchEnabled) {
              if (storeEntityKeys.length <= 1) {
                const baseStoreEntityKey = storeEntityKeys[0] || '';
                primaryKeyFiltersCount++;
                finalValues.forEach((finalValue, finalValueIndex) => {
                  const fullFinalValue = `${baseStoreEntityKey}${storeDelimiter}${finalValue}`;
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
        }
        if (requirePrimaryKeys) {
          throw new ApplicationError(
            `[RedisRepositoryService ${entityName}][Find Error]: ` +
              `The primary key field ${field} is required when requirePrimaryKeys is set to true.`
          );
        }
        if (individualSearchEnabled) {
          throw new ApplicationError(
            `[RedisRepositoryService ${entityName}][Find Error]: ` +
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
        `[RedisRepositoryService ${entityName}][Error]: ` +
          'Either filters or findAll is required when calling the find method.'
      );
    }
    const context: RepositoryFindContext = {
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

  // findAll logic:
  // if doing an inidividual search, go through the store keys one by one; all PKs are required;
  // if doing a wildcard search, iterate a cursor through the whole database until returned to the start
  protected async findAllItems<ResultItem extends Entity | string>(
    context: RepositoryFindContext
  ): Promise<ResultItem[]> {
    const { primaryKeys, schema, store } = this;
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
        `[RedisRepositoryService ${entityName}][Error]: ` +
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
        `${entityStoreKey}${storeEntityKeys[0] || '*'}`,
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

  // non-findAll logic:
  // if doing an inidividual search, go through the store keys one by one; all PKs are required;
  // if doing a wildcard search, iterate a cursor through the whole database until the pagination end is reached
  protected async findPage<ResultItem extends Entity | string>(
    context: RepositoryFindContext,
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
    // TODO: check whether the above is true nad apply it to findAll if it isn't
    const [storeEntityKey] = storeEntityKeys;
    const count: number = perPage || DEFAULT_PER_PAGE_COUNT;
    const limit = count + 1;
    let cursor = (page ? page - 1 : 0) * count;
    let more = false;
    let results: ResultItem[] = [];
    while (results.length < limit) {
      let endReached = false;
      let iterationResults: ResultItem[] = [];
      // get the base results
      if (individualSearchEnabled) {
        const iterationLimit = cursor + limit;
        const iterationPromises: Promise<ResultItem>[] = [];
        for (let i = cursor; i < iterationLimit; i++) {
          const key = storeEntityKeys[i];
          if (!key) {
            endReached = true;
            break;
          }
          iterationPromises.push(
            store.get(`${entityStoreKey}${key}`, { parseToJSON: true })
          );
        }
        iterationResults = (await Promise.all(
          iterationPromises
        )) as ResultItem[];
        cursor = iterationLimit;
      } else {
        const { cursor: newCursor, values: innerResults } = await store.scan(
          `${entityStoreKey}${storeEntityKey}`,
          {
            count,
            cursor,
            parseToJSON: true,
            scanAll: false,
            withValues
          }
        );
        iterationResults = innerResults as ResultItem[];
        if (newCursor === 0) {
          endReached = true;
        } else {
          cursor = newCursor;
        }
      }
      // filter the base results by inner keys, as well as retrieve items from arrays and nested items;
      // the beauty of this approach is that it follows the rules of the pagination regardless of whether
      // the results are coming from nested items or not
      results = results.concat(
        this.getValuesFromResults(iterationResults, {
          filters,
          hasNonPrimaryKeyFilters,
          primaryKeyFiltersToForceCheck
        }).resultItems
      );
      if (endReached) {
        break;
      }
    }
    // determine whether this is the end of the pagination
    if (results.length > count) {
      more = true;
      results = results.slice(0, count);
    }
    return { items: results, more };
  }

  protected async generatePrimaryKeyValue(
    columnName: string,
    type?: EntitySchemaColumnType
  ): Promise<number | string> {
    const { schema, storeDelimiter } = this;
    if (type === EntitySchemaColumnType.Integer) {
      return await this.getNextIncrementValue(columnName);
    }
    if (type === EntitySchemaColumnType.UUIDV4) {
      const newValue = uuid();
      return storeDelimiter === '-' ? newValue.replace(/-/gu, '_') : newValue;
    }
    throw new ApplicationError(
      `[RedisRepositoryService ${schema.name}][Validation Error]: ` +
        `Unrecognized type "${type}" for PK column ${columnName}`
    );
  }

  protected getIncrementKey(columnName: string): string {
    const { schema, storeDelimiter } = this;
    return `increment${storeDelimiter}${schema.storeKey}${storeDelimiter}${columnName}`;
  }

  protected async getNextIncrementValue(columnName: string): Promise<number> {
    const { store } = this;
    const incrementKey = this.getIncrementKey(columnName);
    const currentMaxValue =
      (await store.get<number>(incrementKey, {
        parseToJSON: true
      })) || 0;
    const nextValue = currentMaxValue + 1;
    await store.set(incrementKey, nextValue);
    return nextValue;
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

  // TODO: reduce the large numbers of whole-array iterations by combinging the array methods used
  // here into a big for-loop
  protected getValuesFromResults<ResultItem>(
    inputData: ResultItem[],
    options?: GetValuesFromResultsOptions
  ): { indexes: number[]; resultItems: ResultItem[] } {
    const { primaryKeysMap, schema } = this;
    const { isArray, nestedObjectContainerPath } = schema;
    const {
      filters,
      flattenArray,
      hasNonPrimaryKeyFilters,
      primaryKeyFiltersToForceCheck
    } = options || {};
    const filteredResultIndexes: number[] = [];
    const filteredResults: ResultItem[] = [];
    let initialResults = [...inputData];
    if (nestedObjectContainerPath) {
      initialResults = initialResults.map((item) => {
        if (item && typeof item === 'object' && !(item instanceof Date)) {
          return getNested(item, nestedObjectContainerPath, {
            removeNestedFieldEscapeSign: true
          }).unifiedValue;
        }
        return item;
      }) as ResultItem[];
    }
    // TODO: account for the indexes when flattenning
    if (isArray && (flattenArray || typeof flattenArray === 'undefined')) {
      initialResults = initialResults.flat() as ResultItem[];
    }
    if (hasNonPrimaryKeyFilters && filters) {
      // filter by the results' object data
      initialResults.forEach((resultItem, resultItemIndex) => {
        const filtered = this.filterItem<ResultItem>(resultItem, filters, {
          keysToSkip: primaryKeysMap,
          skippableKeysToForceCheck: primaryKeyFiltersToForceCheck
        });
        if (filtered) {
          filteredResultIndexes.push(resultItemIndex);
          filteredResults.push(resultItem);
        }
      });
    } else {
      initialResults.forEach((resultItem, resultItemIndex) => {
        if (typeof resultItem !== 'undefined' && resultItem !== null) {
          filteredResultIndexes.push(resultItemIndex);
          filteredResults.push(resultItem);
        }
      });
    }
    return { indexes: filteredResultIndexes, resultItems: filteredResults };
  }

  // the primary key values are UUID strings or integers
  protected isPrimaryKeyValue(value: unknown): value is number | string {
    return (
      (typeof value === 'string' && value.length > 0) ||
      typeof value === 'number'
    );
  }

  protected async prepare(
    data: Entity | Entity[],
    options?: PrepareOptions
  ): Promise<{ data: Entity | Entity[]; storeEntityKey: string }> {
    const { isArray } = this.schema;
    const opt = options || ({} as PrepareOptions);
    const {
      generatePrimaryKeys,
      onConflict: optOnConflict,
      validate: optValidate
    } = opt;
    // a string, since an invalid value can come from the options - it's handled below
    const onConflict: string =
      optOnConflict || SaveOptionsOnConflict.ThrowError;
    let preparedData = ld.cloneDeep(data) as GenericObject | GenericObject[];
    // TODO: check this, doesn't look right
    const preparedDataForPrimaryKeyFilters = (
      isArray && Array.isArray(data) ? data[0] : data
    ) as GenericObject;
    // set up the construction of the store keys by primary keys
    // additionally, perform the generation of primary keys, if doing a create opearation
    // TODO: this doesn't work properly with isArray
    const { allPKValuesExist, generatedValues, storeEntityKey } =
      await this.preparePrimaryKeys(
        preparedDataForPrimaryKeyFilters,
        generatePrimaryKeys
      );
    // TODO: this will fail if data is an array
    Object.assign(preparedData, generatedValues);
    if (optValidate) {
      preparedData = await this.validateItems(preparedData);
    }
    // TODO: make cases other than SaveOptionsOnConflict.DoNothing work with isArray
    if (
      (onConflict !== SaveOptionsOnConflict.DoNothing || isArray) &&
      allPKValuesExist
    ) {
      preparedData = await this.resolveConflict({
        data,
        onConflict,
        preparedData,
        storeEntityKey
      });
    }
    return { data: preparedData as Entity | Entity[], storeEntityKey };
  }

  protected async preparePrimaryKeys(
    sourceData: GenericObject,
    generatePrimaryKeys?: boolean
  ): Promise<{
    allPKValuesExist: boolean;
    generatedValues: GenericObject;
    storeEntityKey: string;
  }> {
    const { primaryKeys, schema, storeDelimiter } = this;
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
            `[RedisRepositoryService ${entityName}][Validation Error]: ` +
              `A value is required for non-generated PK column ${columnName}`
          );
        }
        storeEntityKeyParts.push(`${value}`);
        continue;
      }
      if (valueExists) {
        storeEntityKeyParts.push(`${value}`);
        // update the current max value in the index
        if (type === EntitySchemaColumnType.Integer) {
          await this.syncIncrementIndex(columnName, value);
        }
        continue;
      }
      allPKValuesExist = false;
      if (!generatePrimaryKeys || isArray) {
        throw new ApplicationError(
          `[RedisRepositoryService ${entityName}][Validation Error]: ` +
            `A value is required for generated PK column ${columnName} when the generatePrimaryKeys is set to false ` +
            'or isArray is set to true.'
        );
      }
      const newValue = await this.generatePrimaryKeyValue(columnName, type);
      generatedValues[columnName] = newValue;
      storeEntityKeyParts.push(`${newValue}`);
    }
    return {
      allPKValuesExist,
      generatedValues,
      storeEntityKey: storeEntityKeyParts.join(storeDelimiter)
    };
  }

  protected async resolveConflict(options: {
    data: Entity | Entity[];
    onConflict: string;
    preparedData: GenericObject | GenericObject[];
    storeEntityKey: string;
  }): Promise<GenericObject | GenericObject[]> {
    const { columnNames, schema, store, storeDelimiter } = this;
    const { isArray, name: entityName, storeKey: entityStoreKey } = schema;
    const { data, onConflict, preparedData, storeEntityKey } = options;
    const fullStoreEntityKey = `${entityStoreKey}${storeDelimiter}${storeEntityKey}`;
    const hasValue = await store.get<string | undefined>(fullStoreEntityKey, {
      withValues: false
    });
    if (!hasValue) {
      return preparedData;
    }
    if (onConflict === SaveOptionsOnConflict.ThrowError) {
      throw new ApplicationError(
        `[RedisRepositoryService ${entityName}][Unique Error]: An entry already exists for key ${storeEntityKey}.`
      );
    }
    const existingData = await store.get<
      GenericObject<unknown> | GenericObject<unknown>[]
    >(fullStoreEntityKey, {
      parseToJSON: true
    });
    if (onConflict === SaveOptionsOnConflict.Update) {
      // TODO: make this work using getValuesFromResults
      return ld.merge(existingData, preparedData);
    }
    if (onConflict !== SaveOptionsOnConflict.DoNothing || !isArray) {
      throw new ApplicationError(
        `[RedisRepositoryService ${entityName}][Execution Error]: ` +
          `Invalid value "${onConflict}" provided for onConflict.`
      );
    }
    if (Array.isArray(existingData) && existingData.length > 0) {
      const innerFilters: GenericObject = {};
      columnNames.forEach((fieldName) => {
        const fieldValue = data[fieldName as keyof typeof data];
        if (
          typeof fieldValue !== 'undefined' &&
          fieldValue !== null &&
          (typeof fieldValue !== 'string' || fieldValue.length)
        ) {
          innerFilters[fieldName] = fieldValue;
        }
      });
      if (Object.keys(innerFilters).length === 0) {
        throw new ApplicationError(
          `[RedisRepositoryService ${entityName}][Execution Error]: ` +
            'Inner filters are required when search inside nested arrays.'
        );
      }
      const innerData = this.getValuesFromResults(existingData, {
        filters: innerFilters,
        flattenArray: false
      });
      if (innerData.resultItems.length > 0) {
        innerData.resultItems.forEach((resultItem, resultItemIndex) => {
          ld.set(existingData, innerData.indexes[resultItemIndex], resultItem);
        });
        return existingData;
      }
      return existingData.concat(
        Array.isArray(preparedData) ? preparedData : [preparedData]
      );
    }
    // WARNING: this disregards the current values if they're not an array
    if (!Array.isArray(preparedData)) {
      return [preparedData];
    }
    return preparedData;
  }

  async save<ResultItem extends Entity | string = Entity>(
    data: Entity | Entity[],
    options?: SaveOptions
  ): Promise<ResultItem[]> {
    const {
      defaultTTL,
      experimentalDeletionEnabled,
      innerPrimaryKeys,
      primaryKeysMap,
      schema,
      store,
      storeDelimiter
    } = this;
    const {
      isArray,
      nestedObjectContainerPath,
      storeKey: entityStoreKey
    } = schema;
    const {
      delete: optDelete,
      generatePrimaryKeys,
      onConflict,
      transactionId,
      ttl,
      validate: performValidation
    } = options || ({} as SaveOptions);
    const actualData = Array.isArray(data) ? data : [data];
    if (optDelete) {
      const prepareOptions: PrepareOptions = {
        generatePrimaryKeys: false,
        onConflict: SaveOptionsOnConflict.DoNothing,
        validate: false
      };
      const deleteKeys: string[] = [];
      for (const i in actualData) {
        deleteKeys.push(
          `${entityStoreKey}${storeDelimiter}${(await this.prepare(actualData[i], prepareOptions)).storeEntityKey}`
        );
      }
      // delete from arrays and nestedObjects;
      // this is kind of a repeat of find, but with the key paths included and with dedicated
      // filtering by inner primary keys
      if (
        experimentalDeletionEnabled &&
        (isArray || nestedObjectContainerPath) &&
        innerPrimaryKeys.length > 0 &&
        deleteKeys.length > 0
      ) {
        const results = await Promise.all(
          deleteKeys.map((key) =>
            store.get<ResultItem>(key, { parseToJSON: true })
          )
        );
        // const deletePromises: Promise<unknown>[] = [];
        const newResults: ResultItem[] = [];
        results.forEach((resultItem, resultItemIndex) => {
          if (
            !resultItem ||
            typeof resultItem !== 'object' ||
            resultItem instanceof Date
          ) {
            newResults.push(resultItem);
            return;
          }
          let innerPaths: string[] = [];
          let innerValues: ResultItem[] = [];
          if (nestedObjectContainerPath) {
            const { paths, values } = getNested(
              resultItem,
              nestedObjectContainerPath,
              {
                removeNestedFieldEscapeSign: true
              }
            );
            innerPaths = paths;
            innerValues = values as ResultItem[];
            // TODO: combine with isArray
          } else if (isArray) {
            innerValues = resultItem as ResultItem[];
          } else {
            innerValues = [resultItem];
          }
          // TODO: complete this logic
          innerValues.forEach((innerValue, innerValueIndex) => {
            const shouldDelete = this.filterItem<ResultItem>(
              innerValue,
              actualData[resultItemIndex] as GenericObject<unknown>,
              {
                keysToSkip: primaryKeysMap
              }
            );
            if (!shouldDelete) {
              return;
            }
            if (innerPaths[innerValueIndex]) {
              setNested(
                results[resultItemIndex],
                innerPaths[innerValueIndex],
                undefined,
                {
                  removeNestedFieldEscapeSign: true
                }
              );
              return;
            }
            if (isArray) {
              setNested(
                results,
                `${resultItemIndex}`,
                (resultItem as ResultItem[]).splice(innerValueIndex, 1),
                {
                  removeNestedFieldEscapeSign: true
                }
              );
              return;
            }
            results.splice(resultItemIndex, 1);
          });
        });
        return [];
      }
      // default use case - regular people storing regular objects in redis
      if (deleteKeys.length > 0) {
        await store.delete(deleteKeys, { transactionId });
      }
      return deleteKeys as ResultItem[];
    }
    // TODO: create and update in arrays and nestedObjects
    // TODO: differenatiate between create and update based on generatePrimaryKeys
    const prepareOptions: PrepareOptions = {
      generatePrimaryKeys,
      onConflict,
      validate: performValidation
    };
    let results: Entity[] = [];
    if (isArray) {
      const { data: validatedEntity, storeEntityKey } = await this.prepare(
        actualData,
        prepareOptions
      );
      await store.set(
        `${entityStoreKey}${storeDelimiter}${storeEntityKey}`,
        validatedEntity,
        {
          transactionId,
          ttl: ttl || defaultTTL
        }
      );
      results = validatedEntity as Entity[];
    } else {
      for (const i in actualData) {
        const { data: validatedEntity, storeEntityKey } = await this.prepare(
          actualData[i],
          prepareOptions
        );
        await store.set(
          `${entityStoreKey}${storeDelimiter}${storeEntityKey}`,
          validatedEntity,
          {
            transactionId,
            ttl: ttl || defaultTTL
          }
        );
        results.push(validatedEntity as Entity);
      }
    }
    return results as ResultItem[];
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

  protected async validateItems(
    preparedData: GenericObject | GenericObject[]
  ): Promise<GenericObject | GenericObject[]> {
    const { columns, name: entityName } = this.schema;
    const {
      forbidUnknownValues,
      throwErrorOnExtraProperies,
      whitelistProperties
    } = this.validationSettings;
    const itemsToValidate = Array.isArray(preparedData)
      ? preparedData
      : [preparedData];
    const validatedItems: GenericObject[] = [];
    for (const itemToValidate of itemsToValidate) {
      // class-validator's whitelisting would also reject the fields of the nested objects
      const extraProperties: string[] = [];
      for (const key in itemToValidate) {
        if (!Object.hasOwn(columns, key)) {
          extraProperties.push(key);
        }
      }
      if (throwErrorOnExtraProperies && extraProperties.length > 0) {
        throw new ApplicationError(
          `[RedisRepositoryService ${entityName}][Validation Error]: The properties ${extraProperties.join(', ')} aren't columns of the schema.`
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
          `[RedisRepositoryService ${entityName}][Validation Error]: ${validationErrorMessages}`
        );
      }
      validatedItems.push({ ...instance });
    }
    return Array.isArray(preparedData) ? validatedItems : validatedItems[0];
  }
}
