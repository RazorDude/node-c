import path from 'node:path';
import process, { env } from 'node:process';

import { Module } from '@nestjs/common';

import {
  APP_CONFIG_FROM_ENV_KEYS,
  ConfigProviderModule,
  type ConfigProviderModuleOptions,
  DEFAULT_PINO_PARAMS,
  LoggerModule
} from '@node-c/core';

import ld from 'lodash';

import { APIAuthMockModule } from './api/authMock/authMock.module.js';
import { APICoursePlatformDelegatedModule } from './api/coursePlatformDelegated/coursePlatformDelegated.module.js';
import { APICoursePlatformFederatedModule } from './api/coursePlatformFederated/coursePlatformFederated.module.js';
import { APICoursePlatformMembersModule } from './api/coursePlatformMembers/coursePlatformMembers.module.js';
import { APICoursePlatformStandaloneModule } from './api/coursePlatformStandalone/coursePlatformStandalone.module.js';
import { APISSOModule } from './api/sso/sso.module.js';
import * as AppConfigs from './config/config.js';
import { DataAuditModule } from './data/audit/audit.module.js';
import { DataAuthMockModule } from './data/authMock/authMock.module.js';
import { DataCacheModule } from './data/cache/cache.module.js';
import { DataCacheAuthModule } from './data/cacheAuth/cacheAuth.module.js';
import { DataCacheAuthMockModule } from './data/cacheAuthMock/cacheAuthMock.module.js';
import { DataCacheClusterModule } from './data/cacheCluster/cacheCluster.module.js';
import { DataCacheClusterHashmapModule } from './data/cacheClusterHashmap/cacheClusterHashmap.module.js';
import { DataCacheFederatedModule } from './data/cacheFederated/cacheFederated.module.js';
import { DataCacheHashmapModule } from './data/cacheHashmap/cacheHashmap.module.js';
import { DataCacheRedisStandaloneModule } from './data/cacheRedisStandalone/cacheRedisStandalone.module.js';
import { DataCacheSentinelModule } from './data/cacheSentinel/cacheSentinel.module.js';
import { DataCacheSentinelHashmapModule } from './data/cacheSentinelHashmap/cacheSentinelHashmap.module.js';
import { DataCacheSentinelReplicaModule } from './data/cacheSentinelReplica/cacheSentinelReplica.module.js';
import { DataCacheStandaloneModule } from './data/cacheStandalone/cacheStandalone.module.js';
import { DataDBModule } from './data/db/db.module.js';
import { DataDBConfigsModule } from './data/dbConfigs/dbConfigs.module.js';
import { DataDBPostgresModule } from './data/dbPostgres/dbPostgres.module.js';
import { DomainAuthMockModule } from './domain/authMock/authMock.module.js';
import { DomainCoursePlatformDelegatedModule } from './domain/coursePlatformDelegated/coursePlatformDelegated.module.js';
import { DomainCoursePlatformFederatedModule } from './domain/coursePlatformFederated/coursePlatformFederated.module.js';
import { DomainCoursePlatformMembersModule } from './domain/coursePlatformMembers/coursePlatformMembers.module.js';
import { DomainCoursePlatformStandaloneModule } from './domain/coursePlatformStandalone/coursePlatformStandalone.module.js';
import { DomainIAMModule } from './domain/iam/iam.module.js';

const processEnv: NodeJS.ProcessEnv = env;

export class AppModuleBase {
  static readonly configProviderModuleRegisterOptions: ConfigProviderModuleOptions =
    {
      appConfigs: AppConfigs,
      envKeys: ld.merge(APP_CONFIG_FROM_ENV_KEYS, {
        DOMAIN: {
          COURSE_PLATFORM_FEDERATED: {
            JWT_ACCESS_SECRET: 'jwtAccessSecret',
            JWT_ID_SECRET: 'jwtIdSecret',
            JWT_REFRESH_SECRET: 'jwtRefreshSecret',
            OKTA_API_KEY: 'authServiceSettings.okta.nodeC.apiKey',
            OKTA_API_SECRET: 'authServiceSettings.okta.nodeC.apiSecret',
            USER_LOCAL_API_KEY: 'authServiceSettings.userLocal.nodeC.apiKey',
            USER_LOCAL_API_SECRET:
              'authServiceSettings.userLocal.nodeC.apiSecret',
            USER_LOCAL_GET_API_KEY:
              'authServiceSettings.userLocalGet.nodeC.apiKey',
            USER_LOCAL_GET_API_SECRET:
              'authServiceSettings.userLocalGet.nodeC.apiSecret',
            USER_LOCAL_WRONG_ID_SECRET_PROVIDER_JWT_ACCESS_SECRET:
              'authServiceSettings.userLocalWrongIdSecret.nodeC.providerJwtAccessSecret',
            USER_LOCAL_WRONG_ID_SECRET_PROVIDER_JWT_ID_SECRET:
              'authServiceSettings.userLocalWrongIdSecret.nodeC.providerJwtIdSecret',
            USER_LOCAL_WRONG_SECRET_PROVIDER_JWT_ACCESS_SECRET:
              'authServiceSettings.userLocalWrongSecret.nodeC.providerJwtAccessSecret'
          },
          COURSE_PLATFORM_MEMBERS: {
            JWT_ACCESS_SECRET: 'jwtAccessSecret',
            JWT_ID_SECRET: 'jwtIdSecret',
            JWT_REFRESH_SECRET: 'jwtRefreshSecret',
            USER_LOCAL_PASSWORD_SECRET:
              'authServiceSettings.userLocal.secretKey.hashingSecret'
          },
          COURSE_PLATFORM_STANDALONE: {
            JWT_ACCESS_SECRET: 'jwtAccessSecret',
            JWT_ID_SECRET: 'jwtIdSecret',
            JWT_REFRESH_SECRET: 'jwtRefreshSecret',
            MFA_TOTP_RECOVERY_CODE_HASHING_SECRET:
              'mfaServiceSettings.totp.recoveryCodeHashingSecret',
            MFA_TOTP_SECRET_ENCRYPTION_KEY:
              'mfaServiceSettings.totp.secretEncryptionKey',
            OAUTH2_OKTA_CLIENT_ID: 'authServiceSettings.okta.oauth2.clientId',
            OAUTH2_OKTA_CLIENT_SECRET:
              'authServiceSettings.okta.oauth2.clientSecret',
            PASSTHROUGH_API_KEY: 'authServiceSettings.passthrough.nodeC.apiKey',
            PASSTHROUGH_API_SECRET:
              'authServiceSettings.passthrough.nodeC.apiSecret',
            PASSTHROUGH_PROVIDER_JWT_ACCESS_SECRET:
              'authServiceSettings.passthrough.nodeC.providerJwtAccessSecret',
            PASSTHROUGH_PROVIDER_JWT_ID_SECRET:
              'authServiceSettings.passthrough.nodeC.providerJwtIdSecret',
            USER_LOCAL_PASSWORD_SECRET:
              'authServiceSettings.userLocal.secretKey.hashingSecret'
          },
          IAM: {
            MFA_TOTP_RECOVERY_CODE_HASHING_SECRET:
              'mfaServiceSettings.totp.recoveryCodeHashingSecret',
            MFA_TOTP_SECRET_ENCRYPTION_KEY:
              'mfaServiceSettings.totp.secretEncryptionKey',
            OAUTH2_OAUTH2_CLIENT_ID:
              'authServiceSettings.oauth2.oauth2.clientId',
            OAUTH2_OAUTH2_CLIENT_SECRET:
              'authServiceSettings.oauth2.oauth2.clientSecret',
            OAUTH2_OKTA_CLIENT_ID: 'authServiceSettings.okta.oauth2.clientId',
            OAUTH2_OKTA_CLIENT_SECRET:
              'authServiceSettings.okta.oauth2.clientSecret',
            USER_LOCAL_PASSWORD_SECRET:
              'authServiceSettings.userLocal.secretKey.hashingSecret'
          }
        },
        DATA: {
          RDB: {
            PASSWORD_HASHING_SECRET: 'passwordHashing.secret'
          }
        }
      }),
      envKeysParentNames: {
        API: {
          children: {
            COURSE_PLATFORM_DELEGATED: 'coursePlatformDelegated', // _MODULE_TYPE - REST
            COURSE_PLATFORM_FEDERATED: 'coursePlatformFederated', // _MODULE_TYPE - REST
            COURSE_PLATFORM_MEMBERS: 'coursePlatformMembers', // _MODULE_TYPE - REST
            COURSE_PLATFORM_STANDALONE: 'coursePlatformStandalone', // _MODULE_TYPE - REST
            SSO: 'sso' // _MODULE_TYPE - REST
          },
          name: 'api'
        },
        DOMAIN: {
          children: {
            COURSE_PLATFORM_DELEGATED: 'coursePlatformDelegated', // _MODULE_TYPE - COURSE_PLATFORM_DELEGATED
            COURSE_PLATFORM_FEDERATED: 'coursePlatformFederated', // _MODULE_TYPE - COURSE_PLATFORM_FEDERATED
            COURSE_PLATFORM_MEMBERS: 'coursePlatformMembers', // _MODULE_TYPE - COURSE_PLATFORM_MEMBERS
            COURSE_PLATFORM_STANDALONE: 'coursePlatformStandalone', // _MODULE_TYPE - COURSE_PLATFORM_STANDALONE
            IAM: 'iam' // _MODULE_TYPE - IAM
          },
          name: 'domain'
        },
        DATA: {
          children: {
            AUDIT: 'audit', // _MODULE_TYPE - RDB
            CACHE: 'cache', // _MODULE_TYPE - NOSQL
            CACHE_AUTH: 'cacheAuth', // _MODULE_TYPE - NOSQL
            CACHE_AUTH_MOCK: 'cacheAuthMock', // _MODULE_TYPE - NOSQL
            CACHE_CLUSTER: 'cacheCluster', // _MODULE_TYPE - NOSQL
            CACHE_CLUSTER_HASHMAP: 'cacheClusterHashmap', // _MODULE_TYPE - NOSQL
            CACHE_FEDERATED: 'cacheFederated', // _MODULE_TYPE - NOSQL
            CACHE_HASHMAP: 'cacheHashmap', // _MODULE_TYPE - NOSQL
            CACHE_REDIS_STANDALONE: 'cacheRedisStandalone', // _MODULE_TYPE - NOSQL
            CACHE_SENTINEL: 'cacheSentinel', // _MODULE_TYPE - NOSQL
            CACHE_SENTINEL_HASHMAP: 'cacheSentinelHashmap', // _MODULE_TYPE - NOSQL
            CACHE_SENTINEL_REPLICA: 'cacheSentinelReplica', // _MODULE_TYPE - NOSQL
            CACHE_STANDALONE: 'cacheStandalone', // _MODULE_TYPE - NOSQL
            DB: 'db', // _MODULE_TYPE - RDB
            DB_CONFIGS: 'dbConfigs', // _MODULE_TYPE - RDB
            DB_POSTGRES: 'dbPostgres' // _MODULE_TYPE - RDB
          },
          name: 'data'
        }
      },
      useEnvFile: true,
      useEnvFileWithPriority: true
    };
  static readonly imports = [
    ConfigProviderModule.register(
      AppModuleBase.configProviderModuleRegisterOptions
    ),
    LoggerModule.register({
      pinoParams: {
        ...DEFAULT_PINO_PARAMS,
        pinoHttp: {
          ...DEFAULT_PINO_PARAMS.pinoHttp,
          transport: {
            targets: [
              {
                options: {
                  destination: path.resolve(
                    process.cwd(),
                    `logs/app_logs_${processEnv.NODE_ENV}.txt`
                  ),
                  sync: false
                },
                target: 'pino/file'
              },
              {
                options: { destination: 1, sync: false },
                target: 'pino-pretty'
              }
            ]
          }
        }
      }
    }),
    DataAuditModule.register(),
    DataCacheAuthModule.register(),
    DataCacheClusterHashmapModule.register(),
    DataCacheClusterModule.register(),
    DataCacheFederatedModule.register(),
    DataCacheHashmapModule.register(),
    DataCacheModule.register(),
    DataCacheRedisStandaloneModule.register(),
    DataCacheSentinelHashmapModule.register(),
    DataCacheSentinelModule.register(),
    DataCacheSentinelReplicaModule.register(),
    DataCacheStandaloneModule.register(),
    DataDBConfigsModule.register(),
    DataDBModule.register(),
    DataDBPostgresModule.register(),
    DomainCoursePlatformFederatedModule,
    DomainCoursePlatformStandaloneModule
  ];
}

@Module({
  imports: [
    ...AppModuleBase.imports,
    APICoursePlatformDelegatedModule.register(
      APICoursePlatformDelegatedModule.moduleOptions
    ),
    DomainCoursePlatformDelegatedModule,
    DomainIAMModule.register()
  ]
})
export class AppModuleCoursePlatformDelegated extends AppModuleBase {}

@Module({
  imports: [
    ...AppModuleBase.imports,
    APICoursePlatformFederatedModule.register(
      APICoursePlatformFederatedModule.moduleOptions
    ),
    DomainCoursePlatformFederatedModule
  ]
})
export class AppModuleCoursePlatformFederated extends AppModuleBase {}

@Module({
  imports: [
    ...AppModuleBase.imports,
    APICoursePlatformMembersModule.register(
      APICoursePlatformMembersModule.moduleOptions
    ),
    DomainCoursePlatformMembersModule
  ]
})
export class AppModuleCoursePlatformMembers extends AppModuleBase {}

@Module({
  imports: [
    ...AppModuleBase.imports,
    APICoursePlatformStandaloneModule.register(
      APICoursePlatformStandaloneModule.moduleOptions
    ),
    DomainCoursePlatformStandaloneModule
  ]
})
export class AppModuleCoursePlatformStandalone extends AppModuleBase {}

@Module({
  imports: [
    ...AppModuleBase.imports,
    APIAuthMockModule.register(APIAuthMockModule.moduleOptions),
    DataAuthMockModule.register(),
    DataCacheAuthMockModule.register(),
    DomainAuthMockModule
  ]
})
export class AppModuleAuthMock extends AppModuleBase {}

@Module({
  imports: [
    ...AppModuleBase.imports,
    APISSOModule.register(APISSOModule.moduleOptions),
    DomainIAMModule.register()
  ]
})
export class AppModuleSSO extends AppModuleBase {}
