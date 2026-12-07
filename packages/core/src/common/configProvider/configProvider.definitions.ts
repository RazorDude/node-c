import { HttpMethod } from '../definitions/common.constants.js';
import { GenericObject } from '../definitions/common.definitions.js';

/**
 * This object contains the names of the fields within the modules, by module category.
 */
export const APP_CONFIG_FROM_ENV_KEYS: AppConfigFromEnvKeys = {
  API: {
    HTTP: {
      API_KEY: 'apiKey',
      API_SECRET: 'apiSecret',
      HOSTNAME: 'hostname',
      PORT: 'port'
    },
    REST: {
      API_KEY: 'apiKey',
      API_SECRET: 'apiSecret',
      HOSTNAME: 'hostname',
      PORT: 'port'
    }
  },
  DOMAIN: {
    IAM: {
      JWT_ACCESS_SECRET: 'jwtAccessSecret',
      JWT_ID_SECRET: 'jwtIdSecret',
      JWT_REFRESH_SECRET: 'jwtRefreshSecret'
    }
  },
  DATA: {
    NOSQL: {
      HOST: 'host',
      PASSWORD: 'password',
      SENTINEL_PASSWORD: 'sentinelPassword',
      PORT: 'port',
      USER: 'user'
    },
    RDB: {
      DATABASE_NAME: 'database',
      HOST: 'host',
      PASSWORD: 'password',
      PORT: 'port',
      USER: 'user'
    }
  }
};

/**
 * This object contains the names of the module categories and the modules themselves.
 *
 * The module names here are examples, corresponding to the object above.
 *
 * In order for this to work, each module in the .env files should have a key ending with
 *
 * _MODULE_TYPE, whose value correesponds to the values define in the 'children' here.
 */
export const APP_CONFIG_FROM_ENV_KEYS_PARENT_NAMES: AppConfigFromEnvKeysParentNames =
  {
    API: {
      children: {
        HTTP: 'http',
        REST: 'rest'
      },
      name: 'api'
    },
    DOMAIN: {
      children: {
        IAM: 'iam'
      },
      name: 'domain'
    },
    DATA: {
      children: {
        DB: 'db',
        REDIS: 'redis',
        VALKEY: 'valkey'
      },
      name: 'data'
    }
  };

type AppConfigIntermediate = AppConfigCommon &
  AppConfigProfile &
  AppConfigFromEnv;
export type AppConfig = AppConfigIntermediate &
  Required<Pick<AppConfigIntermediate, 'api'>>;
type AppConfigAPIHTTPIntermediate = AppConfigCommonAPIHTTP &
  AppConfigFromEnvAPIHTTP;
export type AppConfigAPIHTTP = AppConfigAPIHTTPIntermediate &
  Required<Pick<AppConfigAPIHTTPIntermediate, 'hostname' | 'port'>>;
export type AppConfigAPIREST = AppConfigCommonAPIREST & AppConfigFromEnvAPIREST;

export type AppConfigDomainIAM = AppConfigCommonDomainIAM &
  AppConfigFromEnvDomainIAM &
  AppConfigProfileDomainIAM;

export enum AppConfigDomainIAMAuthenticationStep {
  Complete = 'complete',
  Initiate = 'initiate'
}

export enum AppConfigDomainIAMMFATOTPAlgorithm {
  SHA1 = 'sha1',
  SHA256 = 'sha256',
  SHA512 = 'sha512'
}

export type AppConfigDataNoSQL = AppConfigCommonDataNoSQL &
  AppConfigFromEnvDataNoSQL &
  // oxlint-disable-next-line typescript/no-duplicate-type-constituents
  AppConfigProfileDataNoSQL;
export type AppConfigDataRDB = AppConfigCommonDataClickHouse &
  AppConfigCommonDataRDB &
  // oxlint-disable-next-line typescript/no-duplicate-type-constituents
  AppConfigCommonDataClickHouse &
  AppConfigFromEnvDataRDB &
  AppConfigProfileDataClickHouse &
  AppConfigProfileDataRDB;

/**
 * Config data held in the common config file.
 */

export interface AppConfigCommon {
  api?: {
    [apiName: string]:
      | GenericObject
      | AppConfigCommonAPIHTTP
      // oxlint-disable-next-line typescript/no-duplicate-type-constituents
      | AppConfigCommonAPIREST
      | undefined;
  };
  domain: { [domainName: string]: GenericObject | AppConfigCommonDomainIAM };
  general: {
    projectName: string;
    projectRootPath: string;
    projectVersion: string;
  };
  data: {
    [moduleName: string]:
      | GenericObject
      | AppConfigCommonDataClickHouse
      | AppConfigCommonDataNoSQL
      | AppConfigCommonDataRDB;
  };
}

export interface AppConfigCommonAPIHTTP {
  allowedOrigins?: string[];
  allowedApiKeyRoutes?: Record<string, HttpMethod[]>;
  apiSecretAlgorithm?: string;
  anonymousAccessRoutes?: Record<string, HttpMethod[]>;
  endpointSecurityMode?: EndpointSecurityMode;
  hostname?: string;
  localSearchForUsersEnabledOnAuthorization?: boolean;
  port?: number;
}
export type AppConfigCommonAPIREST = AppConfigCommonAPIHTTP;

export interface AppConfigCommonDomainIAM {
  accessTokenExpiryStorageTTLMultiplier?: number;
  accessTokenExpiryTimeInMinutes?: number;
  authServiceSettings?: GenericObject<{
    nodeC?: {
      apiSecretHashingAlgorithm?: string;
      completeEndpoint?: string;
      completeEndpointMethod?: HttpMethod;
      initiateEndpoint?: string;
      initiateEndpointMethod?: HttpMethod;
      refreshExternalAccessTokenEndpoint?: string;
      refreshExternalAccessTokenEndpointMethod?: HttpMethod;
    };
    oauth2?: {
      accessTokenAudiences?: string[];
      accessTokenEmailField?: string;
      accessTokenGrantUrl?: string;
      allowedIncomingRedirectUris?: string[];
      authorizationUrl?: string;
      codeChallengeMethod: string; // code_challenge_method
      defaultScope?: string;
      issuerUri?: string;
      redirectUri?: string; // redirect_uri
      verifyTokensLocally?: boolean;
    };
    secretKey?: {
      secretKeyHMACAlgorithm?: string;
    };
    processExternalTokensOnVerify?: boolean;
    steps: AppConfigCommonDomainIAMAuthServiceConfigStepSettings;
  }>;
  checkAccessTokenExistenceLocally?: boolean;
  defaultUserIdentifierField: string;
  mfaServiceSettings?: AppConfigCommonDomainIAMMFAServiceSettings;
  refreshTokenExpiryStorageTTLMultiplier?: number;
  refreshTokenExpiryTimeInHours?: number;
}

export interface AppConfigCommonDomainIAMAuthServiceConfigBaseStepSettings {
  findUser?: boolean;
  findUserBeforeAuth?: boolean;
  stepResultPublicFields?: string[];
  validWithoutUser?: boolean;
}

export interface AppConfigCommonDomainIAMAuthServiceConfigCacheSettings {
  cacheFieldName: string;
  inputFieldName: string;
}

export interface AppConfigCommonDomainIAMAuthServiceConfigCachePopulationSettings {
  data?: boolean | AppConfigCommonDomainIAMAuthServiceConfigCacheSettings[];
  options?: boolean | AppConfigCommonDomainIAMAuthServiceConfigCacheSettings[];
  result?: boolean | AppConfigCommonDomainIAMAuthServiceConfigCacheSettings[];
}

export interface AppConfigCommonDomainIAMAuthServiceConfigCacheUsageSettings {
  data?: AppConfigCommonDomainIAMAuthServiceConfigCacheUsageSettingsItem;
  options?: AppConfigCommonDomainIAMAuthServiceConfigCacheUsageSettingsItem;
  result?: AppConfigCommonDomainIAMAuthServiceConfigCacheUsageSettingsItem;
}

export interface AppConfigCommonDomainIAMAuthServiceConfigCacheUsageSettingsItem {
  overwrite?: boolean;
  use: boolean;
}

export interface AppConfigCommonDomainIAMAuthServiceConfigCompleteSettings extends AppConfigCommonDomainIAMAuthServiceConfigBaseStepSettings {
  authReturnsTokens?: boolean;
  cache?: {
    deleteAfterUse?: boolean;
    required?: boolean;
    settings: AppConfigCommonDomainIAMAuthServiceConfigCacheSettings;
    use?: AppConfigCommonDomainIAMAuthServiceConfigCacheUsageSettings;
  };
  createUser?: boolean;
  decodeReturnedTokens?: boolean;
  findUserInAuthResultBy?: { userFieldName: string; resultFieldName: string };
  findUserInExternalTokenPayloads?: boolean;
  useReturnedTokens?: boolean;
  useReturnedTokensAsLocal?: boolean;
}

export interface AppConfigCommonDomainIAMAuthServiceConfigInitiateSettings extends AppConfigCommonDomainIAMAuthServiceConfigBaseStepSettings {
  cache?: {
    populate?: AppConfigCommonDomainIAMAuthServiceConfigCachePopulationSettings;
    settings: AppConfigCommonDomainIAMAuthServiceConfigCacheSettings;
  };
  skipCompleteStepAllowedOnNoMFA?: boolean;
}

export interface AppConfigCommonDomainIAMAuthServiceConfigStepSettings {
  [AppConfigDomainIAMAuthenticationStep.Complete]: AppConfigCommonDomainIAMAuthServiceConfigCompleteSettings;
  [AppConfigDomainIAMAuthenticationStep.Initiate]: AppConfigCommonDomainIAMAuthServiceConfigInitiateSettings;
}

export interface AppConfigCommonDomainIAMMFAServiceSettings {
  totp?: AppConfigCommonDomainIAMMFATOTPSettings;
}

export interface AppConfigCommonDomainIAMMFATOTPSettings {
  accountNameField: string;
  algorithm: AppConfigDomainIAMMFATOTPAlgorithm;
  digits: number;
  issuer: string;
  periodInSeconds: number;
  recoveryCodesCount: number;
  window: number;
}

export type AppConfigCommonData = {
  failOnConnectionError?: boolean;
  settingsPerEntity?: Record<string, AppConfigCommonDataEntityServiceSettings>;
} & AppConfigCommonDataEntityServiceSettings;

export interface AppConfigCommonDataEntityServiceSettings {
  processFiltersAllowedFieldsEnabled?: boolean;
  processInputAllowedFieldsEnabled?: boolean;
}

export interface AppConfigCommonDataClickHouse extends AppConfigCommonData {
  application?: string;
  requestTimeout?: number;
  type: RDBType;
  useHostParam?: boolean;
}

export interface AppConfigCommonDataNoSQL extends AppConfigCommonData {
  clusterMode?: boolean;
  defaultIndividualSearchEnabled?: boolean;
  defaultTTL?: number;
  sentinelMasterName?: string;
  sentinelMode?: boolean;
  sentinelRole?: 'master' | 'slave';
  storeDelimiter?: string;
  storeKey: string;
  settingsPerEntity?: Record<
    string,
    AppConfigCommonDataNoSQLEntityServiceSettings
  >;
  type: NoSQLType;
  useHashmap?: boolean;
  usePasswordForSentinelPassword?: boolean;
  validationSettings?: AppConfigCommonDataNoSQLValidationSettings;
}

export interface AppConfigCommonDataNoSQLEntityServiceSettings extends AppConfigCommonDataEntityServiceSettings {
  defaultIndividualSearchEnabled?: boolean;
  ttl?: number;
  validationSettings?: AppConfigCommonDataNoSQLValidationSettings;
}

export interface AppConfigCommonDataNoSQLValidationSettings {
  forbidUnknownValues?: boolean;
  throwErrorOnExtraProperies?: boolean;
  isEnabled?: boolean;
  whitelistProperties?: boolean;
}

export interface AppConfigCommonDataRDB extends AppConfigCommonData {
  connectionName: string;
  relationColumnAliasesDepth?: number;
  type: RDBType;
}

/**
 * Config data coming from env files.
 */

export interface AppConfigFromEnv {
  api?: {
    [apiName: string]:
      | GenericObject
      | AppConfigFromEnvAPIHTTP
      // oxlint-disable-next-line typescript/no-duplicate-type-constituents
      | AppConfigFromEnvAPIREST
      | undefined;
  };
  domain?: { [domainName: string]: GenericObject | AppConfigFromEnvDomainIAM };
  data?: {
    [moduleName: string]:
      | GenericObject
      | AppConfigFromEnvDataNoSQL
      | AppConfigFromEnvDataRDB;
  };
}

export interface AppConfigFromEnvAPIHTTP extends AppConfigCommonAPIHTTP {
  apiKey?: string;
  apiSecret?: string;
}

export type AppConfigFromEnvAPIREST = AppConfigFromEnvAPIHTTP;

export interface AppConfigFromEnvDomainIAM {
  jwtAccessSecret: string;
  jwtIdSecret: string;
  jwtRefreshSecret: string;
  authServiceSettings?: GenericObject<{
    nodeC?: {
      apiKey?: string;
      apiSecret?: string;
      providerJwtAccessSecret?: string;
      providerJwtIdSecret?: string;
    };
    oauth2?: {
      clientId: string; // client_id
      clientSecret: string; // client_secret
    };
    secretKey?: {
      hashingSecret?: string;
    };
  }>;
  mfaServiceSettings?: {
    totp?: {
      recoveryCodeHashingSecret: string;
      secretEncryptionKey: string;
    };
  };
}

export interface AppConfigFromEnvKeys {
  [moduleCategory: string]: {
    [moduleType: string]: Record<string, string>;
  };
}

export interface AppConfigFromEnvKeysParentNames {
  [moduleCategory: string]: {
    children: Record<string, string>;
    name: string;
  };
}

export interface AppConfigFromEnvDataNoSQL {
  host: string;
  password: string;
  port: number;
  sentinelPassword?: string;
  user?: string;
}

export interface AppConfigFromEnvDataRDB {
  database: string;
  host: string;
  password: string;
  port: number;
  user: string;
}

/**
 * Config data coming from configProfile files.
 */

export interface AppConfigProfile {
  api?: {
    [apiName: string]:
      | GenericObject
      | AppConfigProfileAPIHTTP
      // oxlint-disable-next-line typescript/no-duplicate-type-constituents
      | AppConfigProfileAPIREST
      | undefined;
  };
  domain?: { [domainName: string]: GenericObject | AppConfigProfileDomainIAM };
  general: {
    environment: AppEnvironment;
    projectName?: string;
    projectVersion?: string;
  };
  data?: {
    [dataModuleName: string]:
      | GenericObject
      | AppConfigProfileDataClickHouse
      | AppConfigProfileDataNoSQL
      | AppConfigProfileDataRDB;
  };
}

export type AppConfigProfileAPIHTTP = AppConfigCommonAPIHTTP;
export type AppConfigProfileAPIREST = AppConfigProfileAPIHTTP;

export interface AppConfigProfileDomainIAM {
  accessTokenExpiryStorageTTLMultiplier?: number;
  accessTokenExpiryTimeInMinutes?: number;
  authServiceSettings?: GenericObject<{
    nodeC?: {
      apiSecretHashingAlgorithm?: string;
      baseUrl?: string;
      completeEndpoint?: string;
      completeEndpointMethod?: HttpMethod;
      initiateEndpoint?: string;
      initiateEndpointMethod?: HttpMethod;
      refreshExternalAccessTokenEndpoint?: string;
      refreshExternalAccessTokenEndpointMethod?: HttpMethod;
    };
    oauth2?: {
      accessTokenAudiences?: string[];
      accessTokenEmailField?: string;
      accessTokenGrantUrl?: string;
      allowedIncomingRedirectUris?: string[];
      authorizationUrl?: string;
      codeChallengeMethod: string; // code_challenge_method
      defaultScope?: string;
      issuerUri?: string;
      redirectUri?: string; // redirect_uri
      verifyTokensLocally?: boolean;
    };
    processExternalTokensOnVerify?: boolean;
    secretKey?: {
      secretKeyHMACAlgorithm?: string;
    };
  }>;
  checkAccessTokenExistenceLocally?: boolean;
  defaultUserIdentifierField?: string;
  refreshTokenExpiryStorageTTLMultiplier?: number;
  refreshTokenExpiryTimeInHours?: number;
}

export type AppConfigProfileDataClickHouse = AppConfigCommonDataClickHouse & {
  protocol?: string;
};
export type AppConfigProfileDataNoSQL = AppConfigCommonDataNoSQL;
export type AppConfigProfileDataRDB = AppConfigCommonDataRDB & {
  typeormExtraOptions?: GenericObject;
};

export enum AppEnvironment {
  Development = 'development',
  Local = 'local',
  Production = 'production',
  Staging = 'staging',
  Test = 'endToEndTests'
}

/**
 * Other config-related definitions.
 */

export interface ConfigProviderModuleOptions extends LoadConfigOptions {
  appConfigs: LoadConfigAppConfigs;
}

// TODO: figure out how to move this to the Domain-IAM package
export enum EndpointSecurityMode {
  Lax = 'lax',
  Strict = 'strict'
}

export interface GenerateOrmconfigOptions {
  entitiesPathInModule: string;
  migrationsPathInModule: string;
  moduleName: string;
  modulePathInProject: string;
  seedsPathInModule?: string;
}

// TODO: figure out how to move this to the Redis package
export enum NoSQLType {
  Redis = 'redis',
  Valkey = 'valkey'
}

// TODO: figure out how to move this to the RDB package
export enum RDBType {
  Aurora = 'aurora',
  ClickHouse = 'clickhouse',
  MySQL = 'mysql',
  PG = 'postgres',
  SQLite = 'sqlite'
}

// the TypeORM driver types that differ from the RDBType values
export const typeORMTypesByRDBType: Partial<Record<RDBType, string>> = {
  [RDBType.Aurora]: RDBType.MySQL,
  [RDBType.SQLite]: 'better-sqlite3'
};

export type LoadConfigAppConfigs<
  AppConfigCommonType extends AppConfigCommon = AppConfigCommon,
  AppConfigProfileType extends AppConfigProfile = AppConfigProfile
> =
  | {
      appConfigCommon: AppConfigCommonType;
    }
  | GenericObject<AppConfigProfileType>;

export interface LoadConfigOptions {
  envKeys?: AppConfigFromEnvKeys;
  envKeysParentNames?: AppConfigFromEnvKeysParentNames;
  envName?: AppEnvironment;
  useEnvFile?: boolean;
  useEnvFileWithPriority?: boolean;
}
