import {
  AppConfigCommonData,
  AppConfigCommonDataEntityServiceSettings
} from '../../common/configProvider/configProvider.definitions.js';
import { ConfigProviderService } from '../../common/configProvider/configProvider.service.js';
import { LoggerService } from '../../common/logger/logger.service.js';

import {
  DataBulkCreatePrivateOptions,
  DataCountPrivateOptions,
  DataCreatePrivateOptions,
  DataDefaultData,
  DataDeleteOptions,
  DataDeletePrivateOptions,
  DataDeleteResult,
  DataFindOneOptions,
  DataFindOnePrivateOptions,
  DataFindOptions,
  DataFindPrivateOptions,
  DataFindResults,
  DataUpdateOptions,
  DataUpdatePrivateOptions,
  DataUpdateResult,
  ProcessObjectAllowedFieldsOptions
} from './data.entity.service.definitions.js';

/**
 * This class is used as a unifying abstraction between RDB and non-RDB entities. It can be used
 * to define classes that are agnostic of the type of persitance.
 */
export abstract class DataEntityService<
  Entity,
  Data extends DataDefaultData<Entity> = DataDefaultData<Entity>
> {
  protected settings: AppConfigCommonDataEntityServiceSettings;

  constructor(
    protected configProvider: ConfigProviderService,
    protected dataModuleName: string,
    protected logger: LoggerService,
    protected entityName: string
  ) {
    const { settingsPerEntity } = configProvider.config.data[
      dataModuleName
    ] as AppConfigCommonData;
    // oxlint-disable-next-line typescript/no-unnecessary-condition
    if (!this.settings) {
      this.settings = settingsPerEntity?.[entityName] || {};
    }
  }

  public abstract bulkCreate(
    data: Data['BulkCreate'],
    options?: unknown,
    privateOptions?: DataBulkCreatePrivateOptions
  ): Promise<Entity[]>;

  public abstract count(
    options: DataFindOptions,
    privateOptions?: DataCountPrivateOptions
  ): Promise<number | undefined>;

  public abstract create(
    data: Data['Create'],
    options?: unknown,
    privateOptions?: DataCreatePrivateOptions
  ): Promise<Entity>;

  public abstract delete(
    options: DataDeleteOptions,
    privateOptions?: DataDeletePrivateOptions
  ): Promise<DataDeleteResult<Entity>>;

  public abstract find(
    options: DataFindOptions,
    privateOptions?: DataFindPrivateOptions
  ): Promise<DataFindResults<Entity>>;

  public abstract findOne(
    options: DataFindOneOptions,
    privateOptions?: DataFindOnePrivateOptions
  ): Promise<Entity | null>;

  public getEntityName(): string {
    return this.entityName;
  }

  // TODO: handle relations' fields
  // oxlint-disable-next-line eslint/require-await -- Legacy.
  protected async processObjectAllowedFields<DataObject = Partial<Entity>>(
    data: DataObject | DataObject[],
    options: ProcessObjectAllowedFieldsOptions
  ): Promise<DataObject | DataObject[]> {
    const { settings } = this;
    const { allowedFields, isEnabled, objectType } = options;
    if (
      isEnabled === false ||
      (typeof isEnabled === 'undefined' &&
        !settings[objectType as keyof typeof settings])
    ) {
      return data;
    }
    const actualData = Array.isArray(data) ? data : [data];
    const processedData: DataObject[] = [];
    actualData.forEach((dataItem) => {
      const processedDataItem = {} as DataObject;
      allowedFields.forEach((fieldName) => {
        const typedFieldName = fieldName as unknown as keyof DataObject;
        const value = dataItem[typedFieldName];
        if (typeof value !== 'undefined') {
          processedDataItem[typedFieldName] = value;
        }
      });
      processedData.push(processedDataItem);
    });
    return processedData.length === 1 ? processedData[0] : processedData;
  }

  public abstract update(
    data: Data['Update'],
    options: DataUpdateOptions,
    privateOptions?: DataUpdatePrivateOptions
  ): Promise<DataUpdateResult<Entity>>;
}
