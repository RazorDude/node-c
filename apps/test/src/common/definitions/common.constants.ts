export const Constants = {
  API_AUTH_MOCK_MODULE_NAME: 'authMock',
  // this is only used for access control
  API_COURSE_PLATFORM_MODULE_NAME: 'coursePlatform',
  API_COURSE_PLATFORM_DELEGATED_MODULE_NAME: 'coursePlatformDelegated',
  API_COURSE_PLATFORM_FEDERATED_MODULE_NAME: 'coursePlatformFederated',
  API_COURSE_PLATFORM_STANDALONE_MODULE_NAME: 'coursePlatformStandalone',
  API_SSO_MODULE_NAME: 'sso',
  DATA_AUDIT_MODULE_NAME: 'audit',
  DATA_AUTH_MOCK_MODULE_CONNECTION_NAME: 'auth_mock_connection',
  DATA_AUTH_MOCK_MODULE_NAME: 'authMock',
  DATA_CACHE_AUTH_MODULE_NAME: 'cacheAuth',
  DATA_CACHE_AUTH_STORE_KEY: 'store-cache-auth',
  DATA_CACHE_CLUSTER_HASHMAP_MODULE_NAME: 'cacheClusterHashmap',
  DATA_CACHE_CLUSTER_HASHMAP_STORE_KEY: 'store-cache-cluster-hashmap',
  DATA_CACHE_CLUSTER_MODULE_NAME: 'cacheCluster',
  DATA_CACHE_CLUSTER_STORE_KEY: 'store-cache-cluster',
  DATA_CACHE_FEDERATED_MODULE_NAME: 'cacheFederated',
  DATA_CACHE_FEDERATED_STORE_KEY: 'store-cache-federated',
  DATA_CACHE_HASHMAP_COURSE_LIBRARIES_STORE_KEY: 'courseLibraries',
  DATA_CACHE_HASHMAP_MODULE_NAME: 'cacheHashmap',
  DATA_CACHE_HASHMAP_STORE_KEY: 'store-cache-hashmap',
  DATA_CACHE_SENTINEL_HASHMAP_MODULE_NAME: 'cacheSentinelHashmap',
  DATA_CACHE_SENTINEL_HASHMAP_STORE_KEY: 'store-cache-sentinel-hashmap',
  DATA_CACHE_SENTINEL_MODULE_NAME: 'cacheSentinel',
  DATA_CACHE_SENTINEL_REPLICA_MODULE_NAME: 'cacheSentinelReplica',
  DATA_CACHE_SENTINEL_STORE_KEY: 'store-cache-sentinel',
  DATA_CACHE_STANDALONE_MODULE_NAME: 'cacheStandalone',
  DATA_CACHE_MODULE_NAME: 'cache',
  DATA_CACHE_STANDALONE_STORE_KEY: 'store-cache-standalone',
  DATA_CACHE_STORE_KEY: 'store-cache',
  DATA_DB_CONFIGS_MODULE_CONNECTION_NAME: 'db_configs_connection',
  DATA_DB_CONFIGS_MODULE_NAME: 'dbConfigs',
  DATA_DB_MODULE_CONNECTION_NAME: 'db_connection',
  DATA_DB_MODULE_NAME: 'db',
  DOMAIN_AUTH_MOCK_MODULE_NAME: 'authMock',
  DOMAIN_COURSE_PLATFORM_AUTH_OKTA_SERVICE_NAME: 'okta',
  DOMAIN_COURSE_PLATFORM_AUTH_PASSTHROUGH_CONSUMER_SERVICE_NAME:
    'passthroughConsumer',
  DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_GET_SERVICE_NAME: 'userLocalGet',
  DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_NO_BASE_URL_SERVICE_NAME:
    'userLocalNoBaseUrl',
  DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_SERVICE_NAME: 'userLocal',
  DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_UNREACHABLE_SERVICE_NAME:
    'userLocalUnreachable',
  DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_WRONG_ID_SECRET_SERVICE_NAME:
    'userLocalWrongIdSecret',
  DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_WRONG_SECRET_SERVICE_NAME:
    'userLocalWrongSecret',
  DOMAIN_COURSE_PLATFORM_DELEGATED_MODULE_NAME: 'coursePlatformDelegated',
  DOMAIN_COURSE_PLATFORM_FEDERATED_MODULE_NAME: 'coursePlatformFederated',
  DOMAIN_COURSE_PLATFORM_STANDALONE_MODULE_NAME: 'coursePlatformStandalone',
  DOMAIN_IAM_MODULE_NAME: 'iam',
  DOMAIN_IAM_AUTH_OAUTH2_NO_REDIRECT_SERVICE_NAME: 'oauth2NoRedirect',
  DOMAIN_IAM_AUTH_OAUTH2_NO_SCOPE_SERVICE_NAME: 'oauth2NoScope',
  DOMAIN_IAM_AUTH_OAUTH2_NO_URLS_SERVICE_NAME: 'oauth2NoUrls',
  DOMAIN_IAM_AUTH_OAUTH2_SERVICE_NAME: 'oauth2',
  DOMAIN_IAM_AUTH_OKTA_SERVICE_NAME: 'okta',
  DOMAIN_IAM_AUTH_PASSTHROUGH_SERVICE_NAME: 'passthrough',
  DOMAIN_IAM_AUTH_USER_LOCAL_SERVICE_NAME: 'userLocal',
  MILLISECONDS_IN_A_SECOND: 1000
};

export const domainMap: {
  [key: string]: {
    domain: string;
    secure: boolean;
    sameSite: boolean | 'lax' | 'strict' | 'none';
  };
} = {
  'http://localhost:2080': {
    domain: 'localhost',
    secure: false,
    sameSite: 'lax'
  },
  'http://localhost:2090': {
    domain: 'localhost',
    secure: false,
    sameSite: 'lax'
  },
  'https://dev.course-platform.node-c.com': {
    domain: '.dev.node-c.com',
    secure: true,
    sameSite: 'none'
  },
  'https://staging.course-platform.node-c.com': {
    domain: '.staging.node-c.com',
    secure: true,
    sameSite: 'none'
  },
  'https://course-platform.node-c.com': {
    domain: '.node-c.com',
    secure: true,
    sameSite: 'none'
  }
};
