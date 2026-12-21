import type { GenericObject } from '../../common/definitions/common.definitions.js';

import type {
  DataBulkCreatePrivateOptions,
  DataCreatePrivateOptions,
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
  DataUpdateResult
} from '../../data/entityService/data.entity.service.definitions.js';

export enum DomainActionSource {
  System = 'system',
  User = 'user'
}

export interface DomainBaseAdditionalServiceOptionsOverrides {
  filterByFirstServiceResultFields?: GenericObject<string>;
  returnData?: boolean;
  returnOriginalItems?: boolean;
  runOnNoFirstServiceResultOnly?: boolean | string;
}

export type DomainBaseOptions<Options> = Options &
  DomainBaseOptionsForAdditionalServices<Options>;

export interface DomainBaseOptionsForAdditionalServices<Options> {
  dataServices?: DomainDataServicesKey[];
  optionsOverridesByService?: GenericObject<
    (Partial<Options> & DomainBaseAdditionalServiceOptionsOverrides) | undefined
  >;
}

export type DomainBaseOptionsForAdditionalServicesFull<
  Options extends object | undefined = undefined,
  SaveAdditionalResultsOptions extends object | undefined = undefined
> = DomainBaseOptionsForAdditionalServices<Options> &
  DomainBaseOptionsWithSearchData<SaveAdditionalResultsOptions>;

export interface DomainBaseOptionsWithSearchData<
  SaveAdditionalResultsOptions extends object | undefined = undefined
> {
  saveAdditionalResultsInFirstService?: {
    saveOptions?: SaveAdditionalResultsOptions;
    serviceName: string;
    useResultsForFirstServiceReturnData?: boolean;
  };
}

// a type, and not an interface, so that it fits the GenericObject of the data private options
export type DomainBasePrivateOptions = {
  requestId?: string;
  source?: DomainActionSource;
  userId?: number | string;
};

export interface DomainBaseResult<Result> {
  result: Result;
  resultsByService?: GenericObject<Result | undefined>;
}

export type DomainBulkCreateData<Entity> = Partial<Entity>[];

export type DomainBulkCreateOptions<Options = object> =
  DomainBaseOptions<Options>;

export type DomainBulkCreatePrivateOptions = DataBulkCreatePrivateOptions &
  DomainBasePrivateOptions;

export type DomainBulkCreateResult<Entity> = DomainBaseResult<Entity[]>;

export type DomainCreateData<Entity> = Partial<Entity>;

export type DomainCreateOptions<Options = object> = DomainBaseOptions<Options>;

export type DomainCreatePrivateOptions = DataCreatePrivateOptions &
  DomainBasePrivateOptions;

export type DomainCreateResult<Entity> = DomainBaseResult<Entity>;

export enum DomainDataEntityServiceType {
  All = 'all',
  Main = 'main'
}

export type DomainDataServicesKey = DomainDataEntityServiceType | string;

export type DomainDeleteOptions<Options = object> = Options &
  DomainBaseOptions<DataDeleteOptions>;

export type DomainDeletePrivateOptions = DataDeletePrivateOptions &
  DomainBasePrivateOptions;

export type DomainDeleteResult<Entity> = DomainBaseResult<
  DataDeleteResult<Entity>
>;

export interface DomainEntityServiceDefaultData<Entity> {
  BulkCreate: DomainBulkCreateData<Entity>;
  Create: DomainCreateData<Entity>;
  Update: DomainUpdateData<Entity>;
}

export type DomainFindOneOptions<Options = object> = Options &
  DomainBaseOptions<DataFindOneOptions> &
  DomainBaseOptionsWithSearchData<DomainCreateOptions>;

export type DomainFindOnePrivateOptions = DataFindOnePrivateOptions &
  DomainBasePrivateOptions;

export type DomainFindOneResult<Entity> = DomainBaseResult<Entity | null>;

export type DomainFindOptions<Options = object> = Options &
  DomainBaseOptions<DataFindOptions> &
  DomainBaseOptionsWithSearchData<DomainBulkCreateOptions>;

export type DomainFindPrivateOptions = DataFindPrivateOptions &
  DomainBasePrivateOptions;

export type DomainFindResult<Entity> = DomainBaseResult<
  DataFindResults<Entity>
>;

export enum DomainMethod {
  BulkCreate = 'bulkCreate',
  Create = 'create',
  Delete = 'delete',
  Find = 'find',
  FindOne = 'findOne',
  Update = 'update'
}

export interface DomainRunMethodInAdditionalServicesOptions<Options> {
  firstServiceResult?: unknown;
  hasFirstServiceResult: boolean;
  methodArgs: unknown[];
  methodName: string;
  optionsArgIndex: number;
  optionsOverridesByService?: GenericObject<
    (Partial<Options> & DomainBaseAdditionalServiceOptionsOverrides) | undefined
  >;
}

export type DomainUpdateData<Entity> = Partial<Entity>;

export type DomainUpdateOptions<Options = object> = Options &
  DomainBaseOptions<DataUpdateOptions>;

export type DomainUpdatePrivateOptions = DataUpdatePrivateOptions &
  DomainBasePrivateOptions;

export type DomainUpdateResult<Entity> = DomainBaseResult<
  DataUpdateResult<Entity>
>;
