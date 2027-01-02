import * as path from 'node:path';
import process from 'node:process';

import {
  Controller,
  type DynamicModule,
  Get,
  Injectable,
  type MiddlewareConsumer,
  Module,
  type NestModule,
  type Provider,
  UseInterceptors
} from '@nestjs/common';

import { Constants as NodeCAPICommonConstants } from '@node-c/api-common';
import {
  HTTPAPIModule,
  type HTTPAPIModuleOptions,
  HTTPAccessControlInterceptor,
  Constants as NodeCAPIHTTPConstants,
  type RequestWithLocals
} from '@node-c/api-http';
import {
  type AppConfigCommon,
  ConfigProviderModule,
  type ConfigProviderModuleOptions,
  Constants as CoreConstants,
  LoggerModule,
  NodeCApp
} from '@node-c/core';
import {
  IAMAuthorizationService,
  IAMTokenManagerService,
  TokenType
} from '@node-c/domain-iam';

import {
  AppVariant,
  StartWithAppVariantItem
} from './startWithAppVariant.definitions.js';

const apiModuleName = 'variantApi';

const appConfigCommon: AppConfigCommon = {
  api: { [apiModuleName]: {} },
  data: {},
  domain: {},
  general: {
    projectName: 'node-c-test-app-app-variant',
    projectRootPath: path.resolve(import.meta.dirname, '../../'),
    projectVersion: '1.0.0'
  }
};
const configProviderOptions: ConfigProviderModuleOptions = {
  appConfigs: { appConfigCommon },
  useEnvFile: false
};
const configProviderOptionsWithHostnameOnly: ConfigProviderModuleOptions = {
  appConfigs: {
    appConfigCommon: {
      ...appConfigCommon,
      api: { [apiModuleName]: { hostname: '127.0.0.1' } }
    }
  },
  useEnvFile: false
};
// loadConfig throws for an env file category that isn't in envKeysParentNames
const configProviderOptionsWithEnv: ConfigProviderModuleOptions = {
  ...configProviderOptions,
  envKeysParentNames: {
    API: { children: { VARIANT_API: apiModuleName }, name: 'api' },
    DATA: { children: {}, name: 'data' },
    DOMAIN: { children: {}, name: 'domain' }
  },
  useEnvFile: true
};
const iamDomainConfig = {
  defaultUserIdentifierField: 'userId',
  jwtAccessSecret: 'VariantAccessSecret'
};
const configProviderOptionsWithIAM: ConfigProviderModuleOptions = {
  ...configProviderOptionsWithEnv,
  appConfigs: {
    appConfigCommon: {
      ...appConfigCommon,
      domain: { [apiModuleName]: iamDomainConfig }
    }
  }
};
const configProviderOptionsWithIAMTokenExistenceCheck: ConfigProviderModuleOptions =
  {
    ...configProviderOptionsWithEnv,
    appConfigs: {
      appConfigCommon: {
        ...appConfigCommon,
        domain: {
          [apiModuleName]: {
            ...iamDomainConfig,
            checkAccessTokenExistenceLocally: true
          }
        }
      }
    }
  };
const configProviderOptionsWithIAMWithoutSecret: ConfigProviderModuleOptions = {
  ...configProviderOptionsWithEnv,
  appConfigs: {
    appConfigCommon: {
      ...appConfigCommon,
      domain: { [apiModuleName]: { ...iamDomainConfig, jwtAccessSecret: '' } }
    }
  }
};

// the middlewares are applied in HTTPAPIModule.configure, so the module class must extend it
@Module({})
class VariantAuthorizationAPIModule extends HTTPAPIModule {}

// sets the request locals without the authorization middleware, which would reject the request without a token
@Module({})
class VariantLocalsAPIModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(
        (req: RequestWithLocals<object>, _res: unknown, next: () => void) => {
          req.locals = {};
          next();
        }
      )
      .forRoutes('*');
  }
}

// the middlewares only run for existing routes
@Controller()
class VariantController {
  @Get()
  get(): string {
    return 'ok';
  }
}

@Controller()
@UseInterceptors(HTTPAccessControlInterceptor)
class VariantAccessControlController {
  @Get()
  get(): string {
    return 'ok';
  }
}

@Injectable()
class VariantTokenManagerService extends IAMTokenManagerService<object> {
  constructor() {
    super({});
  }
}

@Injectable()
class VariantAuthorizationService extends IAMAuthorizationService {
  constructor(tokenManager: VariantTokenManagerService) {
    super(tokenManager);
  }
}

@Module({})
class VariantAPIModule {
  static getAppModule(
    options: ConfigProviderModuleOptions,
    providers?: Provider[],
    apiModuleOptions?: Partial<HTTPAPIModuleOptions>
  ): DynamicModule {
    return {
      imports: [
        ConfigProviderModule.register(options),
        LoggerModule.register(),
        HTTPAPIModule.register({
          controllers: providers ? [VariantController] : undefined,
          folderData: {},
          moduleClass: providers
            ? VariantAuthorizationAPIModule
            : VariantAPIModule,
          moduleName: apiModuleName,
          providers,
          ...apiModuleOptions
        })
      ],
      module: VariantAPIModule
    };
  }
}

const authorizationServiceProvider: Provider = {
  provide: NodeCAPICommonConstants.API_MODULE_AUTHORIZATION_SERVICE,
  useClass: IAMAuthorizationService
};
const middlewareTokenManagerProviders: Provider[] = [
  { provide: CoreConstants.DOMAIN_MODULE_NAME, useValue: apiModuleName },
  {
    provide:
      NodeCAPIHTTPConstants.AUTHORIZATION_MIDDLEWARE_TOKEN_MANAGER_SERVICE,
    useClass: VariantTokenManagerService
  }
];
const tokenManagerAuthorizationProviders: Provider[] = [
  {
    provide: NodeCAPICommonConstants.API_MODULE_AUTHORIZATION_SERVICE,
    useClass: VariantAuthorizationService
  },
  { provide: CoreConstants.DOMAIN_MODULE_NAME, useValue: apiModuleName },
  {
    provide:
      NodeCAPIHTTPConstants.AUTHORIZATION_MIDDLEWARE_TOKEN_MANAGER_SERVICE,
    useExisting: VariantTokenManagerService
  },
  VariantTokenManagerService
];
const listeningStartOptions = {
  apiModulesOptions: [{ apiModuleName, appModuleIndex: 0 }],
  loadConfigOptions: configProviderOptionsWithEnv
};

const variants: Partial<Record<string, StartWithAppVariantItem>> = {
  [AppVariant.APIAccessControlWithoutLocals]: {
    appModule: VariantAPIModule.getAppModule(
      configProviderOptionsWithEnv,
      undefined,
      {
        controllers: [VariantAccessControlController]
      }
    ),
    selfRequestHeaders: {},
    startOptions: listeningStartOptions
  },
  [AppVariant.APIAccessControlWithoutModuleName]: {
    appModule: VariantAPIModule.getAppModule(
      configProviderOptionsWithEnv,
      [{ provide: NodeCAPIHTTPConstants.API_MODULE_NAME, useValue: '' }],
      {
        controllers: [VariantAccessControlController],
        moduleClass: VariantLocalsAPIModule
      }
    ),
    selfRequestHeaders: {},
    startOptions: listeningStartOptions
  },
  [AppVariant.APIAuthorizationLocalTokenWithoutIdentifierField]: {
    appModule: VariantAPIModule.getAppModule(
      configProviderOptionsWithIAM,
      tokenManagerAuthorizationProviders
    ),
    selfRequestTokenOptions: {},
    startOptions: listeningStartOptions
  },
  [AppVariant.APIAuthorizationTokenExistenceCheckWithoutIdentifierField]: {
    appModule: VariantAPIModule.getAppModule(
      configProviderOptionsWithIAMTokenExistenceCheck,
      tokenManagerAuthorizationProviders
    ),
    selfRequestTokenOptions: {},
    startOptions: listeningStartOptions
  },
  [AppVariant.APIAuthorizationWithoutAuthenticationManager]: {
    appModule: VariantAPIModule.getAppModule(configProviderOptionsWithEnv, [
      authorizationServiceProvider,
      ...middlewareTokenManagerProviders
    ]),
    selfRequestHeaders: { authorization: 'Bearer token' },
    startOptions: listeningStartOptions
  },
  [AppVariant.APIAuthorizationWithoutTokenManager]: {
    appModule: VariantAPIModule.getAppModule(configProviderOptionsWithEnv, [
      authorizationServiceProvider
    ]),
    selfRequestHeaders: {},
    startOptions: listeningStartOptions
  },
  [AppVariant.APIAuthorizationServiceWithoutMethods]: {
    appModule: VariantAPIModule.getAppModule(configProviderOptionsWithEnv, [
      {
        provide: NodeCAPICommonConstants.API_MODULE_AUTHORIZATION_SERVICE,
        useValue: {}
      },
      ...middlewareTokenManagerProviders
    ]),
    selfRequestHeaders: { authorization: 'Bearer token' },
    startOptions: listeningStartOptions
  },
  [AppVariant.APINoConfig]: {
    appModule: VariantAPIModule.getAppModule(configProviderOptions),
    startOptions: {
      apiModulesOptions: [{ apiModuleName: 'missingApi', appModuleIndex: 0 }]
    }
  },
  [AppVariant.APINoListener]: {
    appModule: VariantAPIModule.getAppModule(configProviderOptions),
    startOptions: {
      apiModulesOptions: [{ apiModuleName, appModuleIndex: 0 }]
    }
  },
  [AppVariant.APINoPort]: {
    appModule: VariantAPIModule.getAppModule(
      configProviderOptionsWithHostnameOnly
    ),
    startOptions: {
      apiModulesOptions: [{ apiModuleName, appModuleIndex: 0 }]
    }
  },
  [AppVariant.APIStringPort]: {
    appModule: VariantAPIModule.getAppModule(configProviderOptionsWithEnv),
    startOptions: listeningStartOptions
  },
  [AppVariant.Standalone]: {
    appModule: {
      imports: [
        ConfigProviderModule.register(configProviderOptions),
        LoggerModule.register()
      ],
      module: VariantAPIModule
    }
  },
  [AppVariant.TokenManagerExternalTokenAsLocalWithoutExternalToken]: {
    appModule: VariantAPIModule.getAppModule(
      configProviderOptionsWithIAM,
      tokenManagerAuthorizationProviders
    ),
    selfRequestTokenOptions: { useExternalTokenAsLocal: true },
    startOptions: listeningStartOptions
  },
  [AppVariant.TokenManagerPersistWithoutTokensService]: {
    appModule: VariantAPIModule.getAppModule(
      configProviderOptionsWithIAM,
      tokenManagerAuthorizationProviders
    ),
    selfRequestTokenOptions: { persist: true },
    startOptions: listeningStartOptions
  },
  [AppVariant.TokenManagerWithoutSecret]: {
    appModule: VariantAPIModule.getAppModule(
      configProviderOptionsWithIAMWithoutSecret,
      tokenManagerAuthorizationProviders
    ),
    selfRequestTokenOptions: {},
    startOptions: listeningStartOptions
  }
};

const variant = variants[process.env.APP_VARIANT || ''];
if (!variant) {
  throw new Error(`Unknown APP_VARIANT "${process.env.APP_VARIANT}".`);
}

const apps = await NodeCApp.start([variant.appModule], variant.startOptions);
let { selfRequestHeaders } = variant;
if (variant.selfRequestTokenOptions) {
  try {
    const { result } = await apps[0]
      .get(VariantTokenManagerService)
      .create({ type: TokenType.Access }, variant.selfRequestTokenOptions);
    selfRequestHeaders = { authorization: `Bearer ${result.token}` };
  } catch (err) {
    process.stdout.write(
      `Token creation error: ${err instanceof Error ? err.message : String(err)}\n`
    );
  }
}
if (selfRequestHeaders) {
  const response = await fetch(
    `http://${process.env.API_VARIANT_API_HOSTNAME}:${process.env.API_VARIANT_API_PORT}/`,
    { headers: selfRequestHeaders }
  );
  process.stdout.write(`Self request status: ${response.status}\n`);
}
for (const i in apps) {
  await apps[i].close();
}
process.exit(0);
