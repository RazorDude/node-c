import { type AppConfigProfile, AppEnvironment } from '@node-c/core';

export const appConfigProfileEndToEndTests: AppConfigProfile = {
  api: {
    authMock: {
      allowedOrigins: ['localhost'],
      hostname: '0.0.0.0',
      port: 2091
    },
    coursePlatformDelegated: {
      allowedOrigins: ['localhost'],
      hostname: '0.0.0.0',
      port: 2071
    },
    coursePlatformFederated: {
      allowedOrigins: ['localhost'],
      hostname: '0.0.0.0',
      port: 2061
    },
    coursePlatformMembers: {
      allowedOrigins: ['localhost'],
      hostname: '0.0.0.0',
      port: 2041
    },
    coursePlatformStandalone: {
      allowedOrigins: ['localhost'],
      hostname: '0.0.0.0',
      port: 2051
    },
    sso: {
      allowedOrigins: ['localhost'],
      hostname: '0.0.0.0',
      port: 2081
    }
  },
  domain: {
    coursePlatformFederated: {
      authServiceSettings: {
        okta: {
          nodeC: {
            baseUrl: 'http://localhost:2081'
          },
          oauth2: {
            accessTokenAudiences: ['http://localhost:2091'],
            issuerUri: 'http://localhost:2091',
            redirectUri: 'http://localhost:2081/users/auth/okta'
          }
        },
        oktaNoRedirect: {
          nodeC: {
            baseUrl: 'http://localhost:2081'
          }
        },
        userLocal: {
          nodeC: {
            baseUrl: 'http://localhost:2081'
          }
        },
        userLocalCreateUser: {
          nodeC: {
            baseUrl: 'http://localhost:2081'
          }
        },
        userLocalFindUserBeforeAuth: {
          nodeC: {
            baseUrl: 'http://localhost:2081'
          }
        },
        userLocalGet: {
          nodeC: {
            baseUrl: 'http://localhost:2081'
          }
        },
        userLocalRenewalWithoutTokens: {
          nodeC: {
            baseUrl: 'http://localhost:2091'
          }
        },
        userLocalUnreachable: {
          nodeC: {
            baseUrl: 'http://127.0.0.1:1'
          }
        },
        userLocalWithoutUserData: {
          nodeC: {
            baseUrl: 'http://localhost:2091'
          }
        },
        userLocalWrongIdSecret: {
          nodeC: {
            baseUrl: 'http://localhost:2081'
          }
        },
        userLocalWrongSecret: {
          nodeC: {
            baseUrl: 'http://localhost:2081'
          }
        }
      }
    },
    coursePlatformStandalone: {
      authServiceSettings: {
        okta: {
          oauth2: {
            accessTokenAudiences: ['http://localhost:2091'],
            accessTokenGrantUrl: 'http://localhost:2091/oauth2/token',
            allowedIncomingRedirectUris: [
              'http://localhost:2051/users/auth/okta'
            ],
            authorizationUrl: 'http://localhost:2091/oauth2/authorize',
            issuerUri: 'http://localhost:2091',
            redirectUri: 'http://localhost:2051/users/auth/okta',
            userInfoUrl: 'http://localhost:2091/oauth2/userinfo'
          }
        },
        passthrough: {
          nodeC: {
            baseUrl: 'http://localhost:2081'
          }
        }
      }
    },
    iam: {
      authServiceSettings: {
        oauth2: {
          oauth2: {
            accessTokenAudiences: ['http://localhost:2091'],
            accessTokenGrantUrl: 'http://localhost:2091/oauth2/token',
            allowedIncomingRedirectUris: [
              'http://localhost:2081/users/auth/oauth2'
            ],
            authorizationUrl: 'http://localhost:2091/oauth2/authorize',
            issuerUri: 'http://localhost:2091',
            redirectUri: 'http://localhost:2081/users/auth/oauth2'
          }
        },
        oauth2NoLocalVerification: {
          oauth2: {
            accessTokenAudiences: ['http://localhost:2091'],
            issuerUri: 'http://localhost:2091'
          }
        },
        oauth2NoRedirect: {
          oauth2: {
            accessTokenAudiences: ['http://localhost:2091'],
            accessTokenGrantUrl: 'http://localhost:2091/oauth2/token',
            authorizationUrl: 'http://localhost:2091/oauth2/authorize'
          }
        },
        oauth2NoScope: {
          oauth2: {
            accessTokenAudiences: ['http://localhost:2091'],
            authorizationUrl: 'http://localhost:2091/oauth2/authorize',
            issuerUri: 'http://localhost:2091',
            redirectUri: 'http://localhost:2081/users/auth/oauth2NoScope'
          }
        },
        okta: {
          oauth2: {
            accessTokenAudiences: ['http://localhost:2091'],
            accessTokenGrantUrl: 'http://localhost:2091/oauth2/token',
            allowedIncomingRedirectUris: [
              'http://localhost:2081/users/auth/okta'
            ],
            authorizationUrl: 'http://localhost:2091/oauth2/authorize',
            issuerUri: 'http://localhost:2091',
            redirectUri: 'http://localhost:2081/users/auth/okta',
            userInfoUrl: 'http://localhost:2091/oauth2/userinfo'
          }
        },
        userLocal: {
          secretKey: {
            secretKeyHMACAlgorithm: 'sha256'
          }
        }
      }
    }
  },
  general: { environment: AppEnvironment.Test }
};
