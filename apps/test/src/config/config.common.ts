import * as path from 'node:path';

import {
  type AppConfigCommon,
  AppConfigDomainIAMMFATOTPAlgorithm,
  EndpointSecurityMode,
  HttpMethod,
  NoSQLType,
  RDBType
} from '@node-c/core';

import { Constants } from '../common/definitions/common.constants.js';

export const appConfigCommon: AppConfigCommon = {
  api: {
    authMock: {
      anonymousAccessRoutes: {
        '/health': [HttpMethod.GET],
        '/nodeC/users/auth': [HttpMethod.POST],
        '/nodeC/users/tokens': [HttpMethod.PUT],
        // no methods, so it makes no route anonymous - it's here so that routes with parameters are checked
        '/oauth2/:endpoint': [],
        '/oauth2/authorize': [HttpMethod.GET],
        '/oauth2/token': [HttpMethod.POST],
        '/oauth2/userinfo': [HttpMethod.GET],
        '/totp/codes': [HttpMethod.POST],
        '/totp/enrollments': [HttpMethod.POST],
        '/users': [HttpMethod.GET]
      }
    },
    coursePlatformDelegated: {
      endpointSecurityMode: EndpointSecurityMode.Strict,
      localSearchForUsersEnabledOnAuthorization: true
    },
    coursePlatformFederated: {
      localSearchForUsersEnabledOnAuthorization: true,
      anonymousAccessRoutes: {
        '/tokens/introspect': [HttpMethod.POST],
        '/users/auth/okta': [
          // special allowance for testing the oauth2 callback directly, since we don't have a UI
          HttpMethod.GET,
          // only the initiate step here is needed, since the complete step is via the GET above
          HttpMethod.POST
        ],
        '/users/auth/oktaNoRedirect': [HttpMethod.POST],
        '/users/auth/userLocal': [HttpMethod.PATCH, HttpMethod.POST],
        '/users/auth/userLocalCreateUser': [HttpMethod.POST],
        '/users/auth/userLocalFindUserBeforeAuth': [HttpMethod.POST],
        '/users/auth/userLocalGet': [HttpMethod.PATCH, HttpMethod.POST],
        '/users/auth/userLocalNoBaseUrl': [HttpMethod.PATCH, HttpMethod.POST],
        '/users/auth/userLocalUnreachable': [HttpMethod.PATCH, HttpMethod.POST],
        '/users/auth/userLocalWithoutUserData': [HttpMethod.POST],
        '/users/auth/userLocalWrongIdSecret': [HttpMethod.POST],
        '/users/auth/userLocalWrongSecret': [HttpMethod.POST]
      }
    },
    coursePlatformMembers: {
      anonymousAccessRoutes: {
        '/members/auth/userLocal': [HttpMethod.POST]
      },
      localSearchForUsersEnabledOnAuthorization: true
    },
    coursePlatformStandalone: {
      anonymousAccessRoutes: {
        '/users/auth/okta': [
          // special allowance for testing the oauth2 callback directly, since we don't have a UI
          HttpMethod.GET,
          // only the initiate step here is needed, since the complete step is via the GET above
          HttpMethod.POST
        ],
        '/users/auth/oktaNoRedirect': [HttpMethod.POST],
        '/users/auth/userLocal': [HttpMethod.PATCH, HttpMethod.POST]
      },
      localSearchForUsersEnabledOnAuthorization: true
    },
    sso: {
      allowedApiKeyRoutes: {
        '/health': [HttpMethod.POST],
        '/health/upstream': [HttpMethod.GET],
        '/users/auth/passthrough': [HttpMethod.PATCH, HttpMethod.POST],
        '/users/tokens': [HttpMethod.PUT]
      },
      apiSecretAlgorithm: 'sha256',
      anonymousAccessRoutes: {
        '/users/auth/notConfigured': [HttpMethod.POST],
        '/users/auth/oauth2': [HttpMethod.GET, HttpMethod.POST],
        '/users/auth/oauth2NoRedirect': [
          HttpMethod.GET,
          HttpMethod.PATCH,
          HttpMethod.POST
        ],
        '/users/auth/oauth2NoScope': [HttpMethod.POST],
        '/users/auth/oauth2NoUrls': [HttpMethod.GET, HttpMethod.POST],
        '/users/auth/okta': [
          // special allowance for testing the oauth2 callback directly, since we don't have a UI
          HttpMethod.GET,
          // "complete" step  when acting as an authentication provider
          HttpMethod.PATCH,
          // "initiate step"
          HttpMethod.POST
        ],
        '/users/auth/userLocal': [HttpMethod.PATCH, HttpMethod.POST]
      }
    }
  },
  domain: {
    authMock: {
      accessTokenExpiresInSeconds: 3600,
      authorizationCodeLengthInBytes: 16
    },
    coursePlatformFederated: {
      authServiceSettings: {
        okta: {
          nodeC: {
            apiSecretHashingAlgorithm: 'sha256',
            completeEndpoint: '/users/auth/okta',
            completeEndpointMethod: HttpMethod.PATCH,
            initiateEndpoint: '/users/auth/okta',
            initiateEndpointMethod: HttpMethod.POST,
            refreshExternalAccessTokenEndpoint: '/users/tokens',
            refreshExternalAccessTokenEndpointMethod: HttpMethod.PUT
          },
          oauth2: { verifyTokensLocally: true },
          processExternalTokensOnVerify: true
        },
        oktaNoRedirect: {
          nodeC: {
            initiateEndpoint: '/users/auth/okta',
            initiateEndpointMethod: HttpMethod.POST
          },
          oauth2: {}
        },
        userLocal: {
          nodeC: {
            apiSecretHashingAlgorithm: 'sha256',
            completeEndpoint: '/users/auth/userLocal',
            completeEndpointMethod: HttpMethod.PATCH,
            initiateEndpoint: '/users/auth/userLocal',
            initiateEndpointMethod: HttpMethod.POST,
            refreshExternalAccessTokenEndpoint: '/users/tokens',
            refreshExternalAccessTokenEndpointMethod: HttpMethod.PUT
          },
          steps: {
            complete: {},
            initiate: {}
          }
        },
        userLocalCreateUser: {
          nodeC: {
            apiSecretHashingAlgorithm: 'sha256',
            completeEndpoint: '/users/auth/userLocal',
            completeEndpointMethod: HttpMethod.PATCH,
            initiateEndpoint: '/users/auth/userLocal',
            initiateEndpointMethod: HttpMethod.POST
          },
          steps: { complete: { createUser: true } }
        },
        userLocalFindUserBeforeAuth: {
          nodeC: {
            apiSecretHashingAlgorithm: 'sha256',
            completeEndpoint: '/users/auth/userLocal',
            completeEndpointMethod: HttpMethod.PATCH,
            initiateEndpoint: '/users/auth/userLocal',
            initiateEndpointMethod: HttpMethod.POST
          },
          steps: { initiate: { findUser: true, findUserBeforeAuth: true } }
        },
        userLocalGet: {
          nodeC: {
            initiateEndpoint: '/users/auth/okta',
            initiateEndpointMethod: HttpMethod.GET
          }
        },
        userLocalNoBaseUrl: {
          nodeC: {
            initiateEndpoint: '/users/auth/userLocal',
            initiateEndpointMethod: HttpMethod.POST
          },
          steps: {
            // the federated domain has no auth cache, so a completion step that uses it fails
            complete: {
              cache: {
                settings: {
                  cacheFieldName: 'state',
                  inputFieldName: 'data.state'
                },
                use: { data: { use: true } }
              }
            },
            initiate: {}
          }
        },
        userLocalRenewalWithoutTokens: {
          nodeC: {
            refreshExternalAccessTokenEndpoint: '/nodeC/users/tokens',
            refreshExternalAccessTokenEndpointMethod: HttpMethod.PUT
          }
        },
        userLocalUnreachable: {
          nodeC: {
            completeEndpoint: '/users/auth/userLocal',
            completeEndpointMethod: HttpMethod.PATCH,
            initiateEndpoint: '/users/auth/userLocal'
          }
        },
        userLocalWithoutUserData: {
          nodeC: {
            completeEndpoint: '/nodeC/users/auth',
            completeEndpointMethod: HttpMethod.POST,
            initiateEndpoint: '/nodeC/users/auth',
            initiateEndpointMethod: HttpMethod.POST
          }
        },
        userLocalWrongIdSecret: {
          nodeC: {
            completeEndpoint: '/users/auth/userLocal',
            completeEndpointMethod: HttpMethod.PATCH,
            initiateEndpoint: '/users/auth/userLocal',
            initiateEndpointMethod: HttpMethod.POST
          }
        },
        userLocalWrongSecret: {
          nodeC: {
            completeEndpoint: '/users/auth/userLocal',
            completeEndpointMethod: HttpMethod.PATCH,
            initiateEndpoint: '/users/auth/userLocal',
            initiateEndpointMethod: HttpMethod.POST
          }
        }
      },
      checkAccessTokenExistenceLocally: false,
      defaultUserIdentifierField: 'id',
      // the federated app uses the SSO app's tokens as its own
      jwtAcceptedAudiences: [Constants.DOMAIN_IAM_MODULE_NAME]
    },
    coursePlatformMembers: {
      accessTokenExpiryTimeInMinutes: 1,
      authServiceSettings: {
        userLocal: {
          secretKey: {
            secretKeyHMACAlgorithm: 'sha256'
          },
          steps: {
            complete: {
              cache: { settings: { inputFieldName: 'options.context.email' } }
            },
            initiate: {
              cache: { settings: { inputFieldName: 'options.context.email' } }
            }
          }
        }
      },
      checkAccessTokenExistenceLocally: true,
      defaultUserIdentifierField: 'email',
      refreshTokenExpiryTimeInHours: 24
    },
    coursePlatformStandalone: {
      accessTokenExpiryTimeInMinutes: 1,
      authServiceSettings: {
        okta: {
          oauth2: {
            codeChallengeMethod: 'S256',
            defaultScope: 'openid profile email groups offline_access',
            verifyTokensLocally: true
          }
        },
        passthrough: {
          nodeC: {
            apiSecretHashingAlgorithm: 'sha256',
            completeEndpoint: '/users/auth/passthrough',
            completeEndpointMethod: HttpMethod.PATCH,
            initiateEndpoint: '/users/auth/passthrough',
            initiateEndpointMethod: HttpMethod.POST,
            refreshExternalAccessTokenEndpoint: '/users/tokens',
            refreshExternalAccessTokenEndpointMethod: HttpMethod.PUT
          },
          processExternalTokensOnVerify: true
        },
        userLocal: {
          processExternalTokensOnVerify: true,
          secretKey: {
            secretKeyHMACAlgorithm: 'sha256'
          }
        }
      },
      checkAccessTokenExistenceLocally: true,
      defaultUserIdentifierField: 'id',
      mfaServiceSettings: {
        totp: {
          accountNameField: 'email',
          algorithm: AppConfigDomainIAMMFATOTPAlgorithm.SHA1,
          digits: 6,
          issuer: 'node-c',
          periodInSeconds: 30,
          recoveryCodesCount: 8,
          window: 1
        }
      },
      purgeOldFromData: false,
      refreshTokenExpiryTimeInHours: 24
    },
    iam: {
      accessTokenExpiryTimeInMinutes: 1,
      authServiceSettings: {
        oauth2: {
          oauth2: {
            codeChallengeMethod: 'S256',
            defaultScope: 'openid profile email',
            verifyTokensLocally: true
          },
          processExternalTokensOnVerify: true,
          steps: {
            complete: {
              cache: {
                settings: {
                  cacheFieldName: 'state',
                  inputFieldName: 'data.state'
                },
                use: {
                  options: { overwrite: false, use: true },
                  result: { use: false }
                }
              },
              // the auth mock's access tokens have the user's email in "sub", not in the default "username"
              findUserInAuthResultBy: {
                resultFieldName: 'accessTokenPayload.sub',
                userFieldName: 'email'
              }
            },
            initiate: {
              cache: {
                populate: { result: true },
                settings: {
                  cacheFieldName: 'state',
                  inputFieldName: 'result.state'
                }
              }
            }
          }
        },
        oauth2NoLocalVerification: { processExternalTokensOnVerify: true },
        oauth2NoRedirect: {
          oauth2: { codeChallengeMethod: 'S256', defaultScope: 'openid' },
          processExternalTokensOnVerify: true
        },
        oauth2NoScope: {
          oauth2: { codeChallengeMethod: 'S256', verifyTokensLocally: true },
          processExternalTokensOnVerify: true
        },
        oauth2NoUrls: {
          oauth2: { codeChallengeMethod: 'S256', defaultScope: 'openid' },
          processExternalTokensOnVerify: true
        },
        okta: {
          oauth2: {
            codeChallengeMethod: 'S256',
            defaultScope: 'openid profile email groups offline_access',
            verifyTokensLocally: true
          },
          processExternalTokensOnVerify: true,
          steps: {
            complete: { stepResultPublicFields: ['valid'] },
            initiate: {
              stepResultPublicFields: ['authorizationCodeRequestURL', 'valid']
            }
          }
        },
        passthrough: {
          steps: {
            complete: {
              authReturnsTokens: true,
              findUserBeforeAuth: false,
              useReturnedTokens: true
            },
            initiate: { skipCompleteStepAllowedOnNoMFA: true }
          }
        },
        userLocal: {
          secretKey: {
            secretKeyHMACAlgorithm: 'sha256'
          }
        }
      },
      checkAccessTokenExistenceLocally: true,
      defaultUserIdentifierField: 'id',
      mfaServiceSettings: {
        totp: {
          accountNameField: 'email',
          algorithm: AppConfigDomainIAMMFATOTPAlgorithm.SHA1,
          digits: 6,
          issuer: 'node-c',
          periodInSeconds: 30,
          recoveryCodesCount: 8,
          window: 1
        }
      },
      purgeOldFromData: false,
      refreshTokenExpiryTimeInHours: 24
    }
  },
  general: {
    projectName: 'node-c-test-app',
    projectRootPath: path.resolve(import.meta.dirname, '../../'),
    projectVersion: '1.0.0'
  },
  data: {
    audit: { type: RDBType.ClickHouse },
    authMock: {
      connectionName: Constants.DATA_AUTH_MOCK_MODULE_CONNECTION_NAME,
      database: path.resolve(import.meta.dirname, '../../auth-mock.sqlite'),
      type: RDBType.SQLite
    },
    cache: {
      defaultTTL: 3600,
      defaultIndividualSearchEnabled: true,
      settingsPerEntity: {
        course: { defaultIndividualSearchEnabled: false, ttl: 3600 }
      },
      storeKey: Constants.DATA_CACHE_STORE_KEY,
      type: NoSQLType.Redis,
      useHashmap: false
    },
    cacheAuth: {
      defaultIndividualSearchEnabled: true,
      defaultTTL: 600,
      storeDelimiter: ':',
      storeKey: Constants.DATA_CACHE_AUTH_STORE_KEY,
      type: NoSQLType.Valkey,
      useHashmap: false
    },
    cacheAuthMock: {
      defaultIndividualSearchEnabled: true,
      defaultTTL: 3600,
      settingsPerEntity: { authorizationCode: { ttl: 600 } },
      storeKey: Constants.DATA_CACHE_AUTH_MOCK_STORE_KEY,
      type: NoSQLType.Valkey,
      useHashmap: false
    },
    cacheCluster: {
      clusterMode: true,
      defaultTTL: 3600,
      storeKey: Constants.DATA_CACHE_CLUSTER_STORE_KEY,
      type: NoSQLType.Valkey,
      useHashmap: false
    },
    cacheClusterHashmap: {
      clusterMode: true,
      defaultTTL: 3600,
      storeKey: Constants.DATA_CACHE_CLUSTER_HASHMAP_STORE_KEY,
      type: NoSQLType.Valkey
    },
    cacheFederated: {
      defaultTTL: 3600,
      defaultIndividualSearchEnabled: true,
      storeKey: Constants.DATA_CACHE_FEDERATED_STORE_KEY,
      type: NoSQLType.Valkey,
      useHashmap: false
    },
    cacheHashmap: {
      defaultTTL: 3600,
      settingsPerEntity: {
        course: {
          processFiltersAllowedFieldsEnabled: true,
          validationSettings: {
            forbidUnknownValues: false,
            isEnabled: true,
            throwErrorOnExtraProperies: true
          }
        },
        userTournamentsProgress: {
          processFiltersAllowedFieldsEnabled: true,
          ttl: 2_592_000,
          validationSettings: {
            forbidUnknownValues: false,
            isEnabled: true,
            throwErrorOnExtraProperies: true
          }
        }
      },
      storeKey: Constants.DATA_CACHE_HASHMAP_STORE_KEY,
      type: NoSQLType.Redis
    },
    cacheRedisStandalone: {
      defaultTTL: 3600,
      defaultIndividualSearchEnabled: true,
      settingsPerEntity: { importLock: { ttl: 300 } },
      storeKey: Constants.DATA_CACHE_REDIS_STANDALONE_STORE_KEY,
      type: NoSQLType.Redis,
      useHashmap: false
    },
    cacheSentinel: {
      defaultTTL: 3600,
      sentinelMasterName: 'mymaster',
      sentinelMode: true,
      sentinelRole: 'master',
      storeKey: Constants.DATA_CACHE_SENTINEL_STORE_KEY,
      type: NoSQLType.Valkey,
      useHashmap: false,
      usePasswordForSentinelPassword: true
    },
    cacheSentinelHashmap: {
      defaultTTL: 3600,
      sentinelMasterName: 'mymaster',
      sentinelMode: true,
      sentinelRole: 'master',
      storeKey: Constants.DATA_CACHE_SENTINEL_HASHMAP_STORE_KEY,
      type: NoSQLType.Valkey,
      usePasswordForSentinelPassword: true
    },
    cacheSentinelReplica: {
      sentinelMasterName: 'mymaster',
      sentinelMode: true,
      sentinelRole: 'slave',
      storeKey: Constants.DATA_CACHE_SENTINEL_STORE_KEY,
      type: NoSQLType.Valkey,
      useHashmap: false,
      usePasswordForSentinelPassword: true
    },
    cacheStandalone: {
      defaultTTL: 3600,
      defaultIndividualSearchEnabled: true,
      settingsPerEntity: {
        token: { validationSettings: { isEnabled: false } },
        user: { validationSettings: { isEnabled: false } },
        userStepDataItem: { validationSettings: { isEnabled: false } }
      },
      storeKey: Constants.DATA_CACHE_STANDALONE_STORE_KEY,
      type: NoSQLType.Valkey,
      useHashmap: false,
      validationSettings: { isEnabled: true, whitelistProperties: true }
    },
    db: {
      connectionName: Constants.DATA_DB_MODULE_CONNECTION_NAME,
      passwordHashing: { algorithm: 'sha256' },
      relationColumnAliasesDepth: 3,
      settingsPerEntity: {
        course: { processInputAllowedFieldsEnabled: true },
        courseRating: { processFiltersAllowedFieldsEnabled: true }
      },
      type: RDBType.MySQL
    },
    dbConfigs: {
      connectionName: Constants.DATA_DB_CONFIGS_MODULE_CONNECTION_NAME,
      type: RDBType.MySQL
    },
    dbPostgres: {
      connectionName: Constants.DATA_DB_POSTGRES_MODULE_CONNECTION_NAME,
      type: RDBType.PG
    }
  }
};
