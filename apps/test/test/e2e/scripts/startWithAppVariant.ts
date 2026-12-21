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
  IAMTokenManagerService
} from '@node-c/domain-iam';

import { StartWithAppVariantItem } from './startWithAppVariant.definitions.js';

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
  appConfigs: { appConfigCommon }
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
const listeningStartOptions = {
  apiModulesOptions: [{ apiModuleName, appModuleIndex: 0 }],
  loadConfigOptions: configProviderOptionsWithEnv
};

const variants: Partial<Record<string, StartWithAppVariantItem>> = {
  apiAccessControlWithoutLocals: {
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
  apiAccessControlWithoutModuleName: {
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
  apiAuthorizationWithoutAuthenticationManager: {
    appModule: VariantAPIModule.getAppModule(configProviderOptionsWithEnv, [
      authorizationServiceProvider,
      ...middlewareTokenManagerProviders
    ]),
    selfRequestHeaders: { authorization: 'Bearer token' },
    startOptions: listeningStartOptions
  },
  apiAuthorizationWithoutTokenManager: {
    appModule: VariantAPIModule.getAppModule(configProviderOptionsWithEnv, [
      authorizationServiceProvider
    ]),
    selfRequestHeaders: {},
    startOptions: listeningStartOptions
  },
  apiAuthorizationServiceWithoutMethods: {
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
  apiNoConfig: {
    appModule: VariantAPIModule.getAppModule(configProviderOptions),
    startOptions: {
      apiModulesOptions: [{ apiModuleName: 'missingApi', appModuleIndex: 0 }]
    }
  },
  apiNoListener: {
    appModule: VariantAPIModule.getAppModule(configProviderOptions),
    startOptions: {
      apiModulesOptions: [{ apiModuleName, appModuleIndex: 0 }]
    }
  },
  apiStringPort: {
    appModule: VariantAPIModule.getAppModule(configProviderOptionsWithEnv),
    startOptions: listeningStartOptions
  },
  standalone: {
    appModule: {
      imports: [
        ConfigProviderModule.register(configProviderOptions),
        LoggerModule.register()
      ],
      module: VariantAPIModule
    }
  }
};

const variant = variants[process.env.APP_VARIANT || ''];
if (!variant) {
  throw new Error(`Unknown APP_VARIANT "${process.env.APP_VARIANT}".`);
}

const apps = await NodeCApp.start([variant.appModule], variant.startOptions);
if (variant.selfRequestHeaders) {
  const response = await fetch(
    `http://${process.env.API_VARIANT_API_HOSTNAME}:${process.env.API_VARIANT_API_PORT}/`,
    { headers: variant.selfRequestHeaders }
  );
  process.stdout.write(`Self request status: ${response.status}\n`);
}
for (const i in apps) {
  await apps[i].close();
}
process.exit(0);
