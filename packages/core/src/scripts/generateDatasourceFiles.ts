#!/usr/bin/env node
/* oxlint-disable eslint/no-console -- CLI script context. */
import path from 'node:path';
import process, { cwd, env } from 'node:process';
import {
  type AppConfigDataRDB,
  type AppEnvironment,
  type ConfigProviderModuleOptions,
  RDBType
} from '../common/configProvider/configProvider.definitions.js';
import { ConfigProviderService } from '../common/configProvider/configProvider.service.js';

const processEnv: NodeJS.ProcessEnv = env;

(async (): Promise<void> => {
  const logPrefix = '[Node-C][generateDatasourceFiles]';
  console.info(`${logPrefix}: Loading configurations...`);
  const appModule = await import(path.resolve(cwd(), './dist/app.module.js'));
  const {
    appConfigs,
    envKeys,
    envKeysParentNames,
    useEnvFile,
    useEnvFileWithPriority
  } = appModule.AppModuleBase
    .configProviderModuleRegisterOptions as ConfigProviderModuleOptions;
  const envName = processEnv.DATASOURCE_ENV as AppEnvironment;
  const envProfileConfigName = `appConfigProfile${envName.charAt(0).toUpperCase()}${envName.substring(1, envName.length)}`;
  const config = await ConfigProviderService.loadConfig(
    {
      appConfigCommon: appConfigs.appConfigCommon,
      [envProfileConfigName]:
        appConfigs[envProfileConfigName as keyof typeof appConfigs]
    } as ConfigProviderModuleOptions['appConfigs'],
    { envKeys, envKeysParentNames, envName, useEnvFile, useEnvFileWithPriority }
  );
  const { data } = config;
  const moduleNames = processEnv.MODULE_NAMES?.split(',') || [];
  console.info(
    `${logPrefix}: Configurations loaded. Generating files for ${moduleNames.length} modules...`
  );
  for (const i in moduleNames) {
    const moduleName = moduleNames[i];
    const innerLogPrefix = `${logPrefix}[${moduleName}]`;
    console.info(`${innerLogPrefix}: Generating files for the module...`);
    const moduleConfig = data[moduleName] as AppConfigDataRDB;
    if (typeof moduleConfig === 'undefined') {
      console.info(`${innerLogPrefix}: No module config found.`);
      continue;
    }
    const { type: moduleType } = moduleConfig;
    if (
      moduleType === RDBType.ClickHouse ||
      !Object.values(RDBType).includes(moduleType as RDBType)
    ) {
      console.info(
        `${innerLogPrefix}: Module type ${moduleType} is not eligible for file generation.`
      );
      continue;
    }
    await ConfigProviderService.generateOrmconfig(config, {
      entitiesPathInModule: 'entities',
      migrationsPathInModule: 'migrations',
      moduleName,
      modulePathInProject: `src/data/${moduleName}`,
      seedsPathInModule: 'seeds'
    });
    console.info(`${innerLogPrefix}: Module files generated successfully.`);
  }
  console.info(`${logPrefix}: Files generated successfully.`);
})().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
