/* oxlint-disable eslint/no-console -- No other logging method at startup. */

import { DynamicModule, INestApplication, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import {
  type AppConfig,
  type ConfigProviderModuleOptions
} from './common/configProvider/configProvider.definitions.js';
import { ConfigProviderService } from './common/configProvider/configProvider.service.js';
import { LoggerService } from './common/logger/logger.service.js';

export interface NodeCAppAPIModuleOptions {
  apiModuleName: string;
  appModuleIndex: number;
}

export interface NodeCAppGenerateOrmConfigModuleOptions {
  [moduleName: string]:
    | {
        entitiesPathInModule: string;
        migrationsPathInModule: string;
        modulePathInProject: string;
      }
    | undefined;
}

export interface NodeCAppStartOptions {
  apiModulesOptions?: NodeCAppAPIModuleOptions[];
  generateOrmConfig?: boolean;
  generateOrmConfigModuleOptions?: NodeCAppGenerateOrmConfigModuleOptions;
  loadConfigOptions?: ConfigProviderModuleOptions;
}

export class NodeCApp {
  protected static async generateOrmConfigs(
    config: AppConfig,
    moduleOptions?: NodeCAppGenerateOrmConfigModuleOptions
  ): Promise<void> {
    const moduleOptionsPerName = moduleOptions || {};
    const { data } = config;
    for (const moduleName in data) {
      const { type } = data[moduleName];
      if (
        typeof type !== 'string' ||
        !ConfigProviderService.typeORMDataModuleTypes[type]
      ) {
        continue;
      }
      await ConfigProviderService.generateOrmconfig(config, {
        ...(moduleOptionsPerName[moduleName] || {
          entitiesPathInModule: 'entities',
          migrationsPathInModule: 'migrations',
          modulePathInProject: `src/data/${moduleName}`,
          seedsPathInModule: 'seeds'
        }),
        moduleName
      });
    }
  }

  protected static getListenerConfig(
    hostname: unknown,
    port: unknown
  ): { hostname: string; port: number | string } | undefined {
    if (typeof hostname !== 'string' || hostname.length === 0) {
      return undefined;
    }
    // the port is a string when it comes from the environment
    if (
      (typeof port === 'number' && Boolean(port)) ||
      (typeof port === 'string' && port.length > 0)
    ) {
      return { hostname, port };
    }
    return undefined;
  }

  static async start(
    appModules: (DynamicModule | Type)[],
    options?: NodeCAppStartOptions
  ): Promise<INestApplication<unknown>[]> {
    console.info(`[Node-C]: Launching ${appModules.length} applications...`);
    const {
      apiModulesOptions,
      generateOrmConfig,
      generateOrmConfigModuleOptions,
      loadConfigOptions
    } = options || {};
    const apiModulesOptionsMap = new Map<string, NodeCAppAPIModuleOptions>();
    const apps: INestApplication<unknown>[] = [];
    let config: AppConfig | undefined;
    // generate the ormconfig.json files for the RDB data modules that use TypeOrm, such as MySQL and PostgreSQL
    if (loadConfigOptions) {
      console.info('[Node-C]: Loading configurations...');
      const { appConfigs, ...otherOptions } = loadConfigOptions;
      config = await ConfigProviderService.loadConfig(appConfigs, otherOptions);
      if (generateOrmConfig) {
        await NodeCApp.generateOrmConfigs(
          config,
          generateOrmConfigModuleOptions
        );
      }
      console.info('[Node-C]: Configurations loaded.');
    }
    if (apiModulesOptions?.length) {
      apiModulesOptions.forEach((item) => {
        apiModulesOptionsMap.set(`${item.appModuleIndex}`, item);
      });
    }
    try {
      for (const i in appModules) {
        console.info(`[Node-C]: Preparing app module no. ${i}...`);
        // create the nest app from the module
        const apiModuleOptions = apiModulesOptionsMap.get(i);
        if (!apiModuleOptions) {
          console.info(
            `[Node-C][${i}]: No api module found. Creating standalone app...`
          );
          const app = await NestFactory.createApplicationContext(appModules[i]);
          app.useLogger(app.get(LoggerService));
          apps.push(app as INestApplication);
          console.info(`[Node-C][${i}]: Standalone created successfully.`);
          continue;
        }
        const { apiModuleName } = apiModuleOptions;
        console.info(
          `[Node-C][${i}]: Api module found. Creating network app...`
        );
        const app = await NestFactory.create(appModules[i], {
          bodyParser: false
        });
        apps.push(app);
        app.useLogger(app.get(LoggerService));
        console.info(
          `[Node-C]: Created a network app for module no ${i} (API module name "${apiModuleName}").`
        );
        if (!config) {
          config = app.get(ConfigProviderService).config;
        }
        const { api: apiConfigs } = config;
        const apiConfig = apiConfigs[apiModuleName];
        // start an API server, if requested in the options
        if (!apiConfig) {
          console.info(`[Node-C][${i}/${apiModuleName}]: No API config found.`);
          continue;
        }
        const listenerConfig = NodeCApp.getListenerConfig(
          apiConfig.hostname,
          apiConfig.port
        );
        if (!listenerConfig) {
          console.info(
            `[Node-C][${i}/${apiModuleName}]: No listener configuration found.`
          );
          continue;
        }
        const { hostname, port } = listenerConfig;
        console.info(`[Node-C][${i}/${apiModuleName}]: Starting listeners...`);
        await app.listen(port, hostname);
        console.info(
          `[NODE-C][${i}/${apiModuleName}] Server listening at ${hostname}:${port}.`
        );
      }
    } catch (error) {
      // the lifecycle hooks may have run already, so the apps must close to release the connections that they opened
      const closings: Promise<void>[] = [];
      for (const app of apps) {
        closings.push(app.close());
      }
      const closeResults = await Promise.allSettled(closings);
      for (const closeResult of closeResults) {
        if (closeResult.status === 'rejected') {
          console.error(
            '[Node-C]: Failed to close an app after a failed start:',
            closeResult.reason
          );
        }
      }
      throw error;
    }
    return apps;
  }
}
