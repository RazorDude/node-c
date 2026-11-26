import * as path from 'node:path';
import process from 'node:process';

import { type DynamicModule, Module } from '@nestjs/common';

import { HTTPAPIModule } from '@node-c/api-http';
import {
  type AppConfigCommon,
  ConfigProviderModule,
  type ConfigProviderModuleOptions,
  LoggerModule,
  NodeCApp
} from '@node-c/core';

import { StartWithAppVariantItem } from './startWithAppVariant.definitions.js';

const apiModuleName = 'variantApi';

// no hostname, so that the API module has a config, but no listener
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
// neither envName nor NODE_ENV is set, so the local environment is used
const configProviderOptions: ConfigProviderModuleOptions = {
  appConfigs: { appConfigCommon }
};
// the hostname and port come from the API_VARIANT_API_* env vars, so the port is a string; the env file has modules of
// all categories, and loadConfig throws for a category that isn't in envKeysParentNames
const configProviderOptionsWithEnv: ConfigProviderModuleOptions = {
  ...configProviderOptions,
  envKeysParentNames: {
    API: { children: { VARIANT_API: apiModuleName }, name: 'api' },
    DATA: { children: {}, name: 'data' },
    DOMAIN: { children: {}, name: 'domain' }
  },
  useEnvFile: true
};

@Module({})
class VariantAPIModule {}

const getAppModule = (options: ConfigProviderModuleOptions): DynamicModule => ({
  imports: [
    ConfigProviderModule.register(options),
    LoggerModule.register(),
    HTTPAPIModule.register({
      folderData: {},
      moduleClass: VariantAPIModule,
      moduleName: apiModuleName
    })
  ],
  module: VariantAPIModule
});

const variants: Partial<Record<string, StartWithAppVariantItem>> = {
  apiNoConfig: {
    appModule: getAppModule(configProviderOptions),
    startOptions: {
      apiModulesOptions: [{ apiModuleName: 'missingApi', appModuleIndex: 0 }]
    }
  },
  apiNoListener: {
    appModule: getAppModule(configProviderOptions),
    startOptions: {
      apiModulesOptions: [{ apiModuleName, appModuleIndex: 0 }]
    }
  },
  apiStringPort: {
    appModule: getAppModule(configProviderOptionsWithEnv),
    startOptions: {
      apiModulesOptions: [{ apiModuleName, appModuleIndex: 0 }],
      loadConfigOptions: configProviderOptionsWithEnv
    }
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
for (const i in apps) {
  await apps[i].close();
}
process.exit(0);
