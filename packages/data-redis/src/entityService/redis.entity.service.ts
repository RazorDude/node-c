import {
  AppConfigCommonDataNoSQLEntityServiceSettings,
  ApplicationError,
  ConfigProviderService,
  DataDeleteResult,
  DataEntityService,
  DataFindResults,
  DataOrderByDirection,
  DataSaveOnConflict,
  DataUpdateResult,
  GenericObject,
  LoggerService,
  ProcessObjectAllowedFieldsType
} from '@node-c/core';

import ld from 'lodash';

import { Constants } from '../common/definitions/common.constants.js';
import { RedisRepositoryService } from '../repository/redis.repository.service.js';
import { RedisStoreService } from '../store/redis.store.service.js';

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
  ServiceSaveOptions,
  UpdateOptions,
  UpdatePrivateOptions
} from './redis.entity.service.definitions.js';

// TODO: support "pseudo-relations"
// TODO: support update of multiple items in the update method
export class RedisEntityService<
  Entity extends object
> extends DataEntityService<Entity> {
  declare protected settings: AppConfigCommonDataNoSQLEntityServiceSettings;
  declare protected settingsPerEntity: Partial<
    Record<string, AppConfigCommonDataNoSQLEntityServiceSettings>
  >;

  constructor(
    protected configProvider: ConfigProviderService,
    protected logger: LoggerService,
    protected repository: RedisRepositoryService<Entity>,
    protected store: RedisStoreService
  ) {
    super(configProvider, repository.dataModuleName, logger);
  }

  protected getSettings(): AppConfigCommonDataNoSQLEntityServiceSettings {
    return {
      ...this.settings,
      ...this.settingsPerEntity[this.repository.entityName]
    };
  }

  async bulkCreate(
    data: Partial<Entity>[],
    options?: BulkCreateOptions,
    privateOptions?: BulkCreatePrivateOptions
  ): Promise<Entity[]> {
    const { store } = this;
    const actualOptions = options || {};
    const actualPrivateOptions = privateOptions || {};
    const { forceTransaction, onConflict, transactionId } = actualOptions;
    if (!transactionId && forceTransaction) {
      const tId = store.createTransaction();
      const result = await this.bulkCreate(
        data,
        { ...actualOptions, transactionId: tId },
        actualPrivateOptions
      );
      await store.endTransaction(tId);
      return result;
    }
    const { processInputAllowedFieldsEnabled, ttl, validate } =
      actualPrivateOptions;
    return await this.save(data, {
      generatePrimaryKeys: true,
      onConflict,
      processObjectAllowedFieldsEnabled: processInputAllowedFieldsEnabled,
      transactionId,
      ttl,
      validate
    });
  }

  async count(
    options: CountOptions,
    privateOptions?: CountPrivateOptions
  ): Promise<number | undefined> {
    const { repository } = this;
    const { filters, findAll } = options;
    const { allowCountWithoutFilters, processFiltersAllowedFieldsEnabled } =
      privateOptions || {};
    const parsedFilters = (await this.processObjectAllowedFields<GenericObject>(
      filters || {},
      {
        allowedFields: repository.columnNames,
        isEnabled: processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      }
    )) as GenericObject;
    if (!(allowCountWithoutFilters || Object.keys(parsedFilters).length > 0)) {
      throw new ApplicationError(
        'At least one filter field for counting is required.'
      );
    }
    return (
      await repository.find({
        filters: parsedFilters,
        findAll,
        individualSearch: false
      })
    ).items.length;
  }

  async create(
    data: Partial<Entity>,
    options?: CreateOptions,
    privateOptions?: CreatePrivateOptions
  ): Promise<Entity> {
    const { store } = this;
    const actualOptions = options || {};
    const actualPrivateOptions = privateOptions || {};
    const { forceTransaction, onConflict, transactionId } = actualOptions;
    if (!transactionId && forceTransaction) {
      const tId = store.createTransaction();
      const result = await this.create(
        data,
        { ...actualOptions, transactionId: tId },
        actualPrivateOptions
      );
      await store.endTransaction(tId);
      return result;
    }
    const { processInputAllowedFieldsEnabled, ttl, validate } =
      actualPrivateOptions;
    const saveResult = await this.save<Partial<Entity>, Entity>(
      Array.isArray(data) ? data[0] : data,
      {
        generatePrimaryKeys: false,
        onConflict,
        processObjectAllowedFieldsEnabled: processInputAllowedFieldsEnabled,
        transactionId,
        ttl,
        validate
      }
    );
    return Array.isArray(saveResult) ? saveResult[0] : saveResult;
  }

  async delete(
    options: DeleteOptions,
    privateOptions?: DeletePrivateOptions
  ): Promise<DataDeleteResult<Entity>> {
    const { repository, store } = this;
    const { filters, forceTransaction, returnOriginalItems, transactionId } =
      options;
    const actualPrivateOptions = privateOptions || {};
    if (!transactionId && forceTransaction) {
      const tId = store.createTransaction();
      const result = await this.delete(
        { ...options, transactionId: tId },
        actualPrivateOptions
      );
      await store.endTransaction(tId);
      return result;
    }
    const { processFiltersAllowedFieldsEnabled, requirePrimaryKeys = true } =
      actualPrivateOptions;
    const parsedFilters = (await this.processObjectAllowedFields<GenericObject>(
      filters,
      {
        allowedFields: repository.columnNames,
        isEnabled: processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      }
    )) as GenericObject;
    if (Object.keys(parsedFilters).length === 0) {
      throw new ApplicationError(
        'At least one filter field for deleting data is required.'
      );
    }
    const { items: itemsToDelete } = await this.find(
      { filters, findAll: true },
      { requirePrimaryKeys }
    );
    const results: string[] = await this.save(itemsToDelete, {
      delete: true,
      generatePrimaryKeys: false,
      transactionId
    });
    const dataToReturn: DataDeleteResult<Entity> = { count: results.length };
    if (returnOriginalItems) {
      dataToReturn.originalItems = itemsToDelete;
    }
    return dataToReturn;
  }

  async find(
    options: FindOptions,
    privateOptions?: FindPrivateOptions
  ): Promise<DataFindResults<Entity>> {
    const { repository } = this;
    const {
      filters,
      individualSearch,
      orderBy,
      page: optPage,
      perPage: optPerPage,
      findAll: optFindAll
    } = options;
    const {
      getTotalCount = true,
      processFiltersAllowedFieldsEnabled,
      requirePrimaryKeys
    } = privateOptions || {};
    // make sure it's truly a number - it could come as string from GET requests
    const page = optPage
      ? Number.parseInt(optPage as unknown as string, 10)
      : 1;
    // same as above - must be a number
    const perPage = optPerPage
      ? Number.parseInt(optPerPage as unknown as string, 10)
      : Constants.DEFAULT_PER_PAGE;
    const findAll = optFindAll === true || (optFindAll as unknown) === 'true';
    const findResults: DataFindResults<Entity> = {
      page: 1,
      perPage: 0,
      items: [],
      more: false
    };
    const parsedFilters = (await this.processObjectAllowedFields<GenericObject>(
      filters || {},
      {
        allowedFields: repository.columnNames,
        isEnabled: processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      }
    )) as GenericObject;
    if (!findAll) {
      findResults.page = page;
      findResults.perPage = perPage;
    }
    const { items, more } = await repository.find(
      {
        filters: parsedFilters,
        findAll,
        individualSearch,
        page,
        perPage
      },
      { requirePrimaryKeys }
    );
    if (findAll) {
      findResults.perPage = items.length;
      if (orderBy) {
        findResults.items = (items as Record<string, number | string>[]).sort(
          (a, b) => {
            let result = 0;
            for (const fieldName in orderBy) {
              const aValue = a[fieldName];
              const bValue = b[fieldName];
              const orderDirection = orderBy[fieldName];
              if (aValue === bValue) {
                continue;
              }
              if (
                `${orderDirection}`.toUpperCase() === DataOrderByDirection.Desc
              ) {
                result = aValue < bValue ? 1 : -1;
                break;
              }
              result = aValue > bValue ? 1 : -1;
              break;
            }
            return result;
          }
        ) as Entity[];
      } else {
        findResults.items = items;
      }
    } else {
      findResults.items = items;
      findResults.more = more;
      if (getTotalCount) {
        findResults.totalCount = await this.count(options, {
          allowCountWithoutFilters: true
        });
      }
    }
    return findResults;
  }

  async findOne(
    options: FindOneOptions,
    privateOptions?: FindOnePrivateOptions
  ): Promise<Entity | null> {
    const { filters } = options;
    const { processFiltersAllowedFieldsEnabled, requirePrimaryKeys } =
      privateOptions || {};
    const parsedFilters = (await this.processObjectAllowedFields<GenericObject>(
      filters,
      {
        allowedFields: this.repository.columnNames,
        isEnabled: processFiltersAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Filters
      }
    )) as GenericObject;
    if (Object.keys(parsedFilters).length === 0) {
      throw new ApplicationError(
        'At least one filter field is required for the findOne method.'
      );
    }
    const result = await this.repository.find(
      { filters, individualSearch: true, page: 1, perPage: 1 },
      { requirePrimaryKeys }
    );
    return result.items[0] || null;
  }

  protected async save<
    Data extends Partial<Entity> | Partial<Entity>[],
    ReturnData = unknown
  >(data: Data, options: ServiceSaveOptions): Promise<ReturnData> {
    const { repository } = this;
    const { validationSettings } = this.getSettings();
    const {
      delete: optDelete,
      generatePrimaryKeys,
      onConflict,
      processObjectAllowedFieldsEnabled,
      transactionId,
      ttl,
      validate
    } = options;
    if (optDelete) {
      return (await repository.save(data as unknown as Entity, {
        delete: true,
        generatePrimaryKeys: false,
        transactionId,
        validate: false
      })) as ReturnData;
    }
    const dataToSave: Data | Data[] =
      await this.processObjectAllowedFields<Data>(data, {
        allowedFields: repository.columnNames,
        isEnabled: processObjectAllowedFieldsEnabled,
        objectType: ProcessObjectAllowedFieldsType.Input
      });
    return (await repository.save(dataToSave as Entity, {
      generatePrimaryKeys,
      onConflict,
      transactionId,
      ttl,
      validate:
        typeof validate === 'undefined'
          ? Boolean(validationSettings?.isEnabled)
          : validate
    })) as ReturnData;
  }

  // TODO: reduce to need to double 2 finds (one here and one in the repository's save method)
  // by refactoring both methods
  async update(
    data: Entity,
    options: UpdateOptions,
    privateOptions?: UpdatePrivateOptions
  ): Promise<DataUpdateResult<Entity>> {
    const { store } = this;
    const {
      filters,
      forceTransaction,
      returnData,
      returnOriginalItems,
      transactionId
    } = options;
    const actualPrivateOptions = privateOptions || {};
    if (!transactionId && forceTransaction) {
      const tId = store.createTransaction();
      const result = await this.update(
        data,
        { ...options, transactionId: tId },
        actualPrivateOptions
      );
      await store.endTransaction(tId);
      return result;
    }
    const {
      processFiltersAllowedFieldsEnabled,
      processInputAllowedFieldsEnabled,
      requirePrimaryKeys = true,
      ttl,
      validate
    } = actualPrivateOptions;
    const dataToReturn: DataUpdateResult<Entity> = {};
    const { items: itemsToUpdate } = await this.find(
      { filters, findAll: true },
      { processFiltersAllowedFieldsEnabled, requirePrimaryKeys }
    );
    if (itemsToUpdate.length === 0) {
      dataToReturn.count = 0;
      if (returnData) {
        dataToReturn.items = [];
      }
      if (returnOriginalItems) {
        dataToReturn.originalItems = [];
      }
      return dataToReturn;
    }
    const updateResult = await this.save<Entity[], Entity[]>(
      itemsToUpdate.map((item) => ld.merge({}, item, data)),
      {
        generatePrimaryKeys: false,
        onConflict: DataSaveOnConflict.Update,
        processObjectAllowedFieldsEnabled: processInputAllowedFieldsEnabled,
        transactionId,
        ttl,
        validate
      }
    );
    dataToReturn.count = updateResult.length;
    if (returnData) {
      dataToReturn.items = updateResult;
    }
    if (returnOriginalItems) {
      dataToReturn.originalItems = itemsToUpdate;
    }
    return dataToReturn;
  }
}
