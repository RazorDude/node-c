import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { env } from 'node:process';

import { Inject, Injectable } from '@nestjs/common';

import * as dotenv from 'dotenv';
import ld from 'lodash';

import { Constants } from '../definitions/common.constants.js';
import { GenericObject } from '../definitions/common.definitions.js';
import { setNested } from '../utils/setNested/setNested.method.js';
import {
  APP_CONFIG_FROM_ENV_KEYS as APP_CONFIG_FROM_ENV_KEYS_DEFAULT,
  APP_CONFIG_FROM_ENV_KEYS_PARENT_NAMES as APP_CONFIG_FROM_ENV_KEYS_PARENT_NAMES_DEFAULT,
  typeORMTypesByRDBType
} from './configProvider.constants.js';
import {
  type AppConfigDataRDB,
  type AppConfig as AppConfigDefault,
  type AppConfigFromEnvKeys,
  AppEnvironment,
  type GenerateOrmconfigOptions,
  type LoadConfigAppConfigs,
  type LoadConfigOptions,
  RDBType
} from './configProvider.definitions.js';

const regExps = {
  base: new RegExp(/^base$/),
  entity: new RegExp(/\.entity\./),
  sub: new RegExp(/\.subscriber\./),
  trailingSlash: new RegExp(/\/$/),
  trailingTs: new RegExp(/\.ts$/)
};

@Injectable()
export class ConfigProviderService<
  AppConfig extends AppConfigDefault = AppConfigDefault
> {
  static readonly typeORMDataModuleTypes: GenericObject<boolean | undefined> = {
    [RDBType.Aurora]: true,
    [RDBType.MySQL]: true,
    [RDBType.PG]: true,
    [RDBType.SQLite]: true
  };

  constructor(
    @Inject(Constants.CONFIG)
    public config: AppConfig
  ) {}

  // TODO: consider moving this into the data-rdb package
  static async generateOrmconfig<
    AppConfigForOrmConfig extends AppConfigDefault = AppConfigDefault
  >(
    config: AppConfigForOrmConfig,
    options: GenerateOrmconfigOptions
  ): Promise<void> {
    const {
      general: { environment, projectRootPath },
      data
    } = config;
    const {
      entitiesPathInModule,
      migrationsPathInModule,
      moduleName,
      modulePathInProject,
      seedsPathInModule
    } = options;

    const entitiesDirPath = path.join(
      projectRootPath,
      modulePathInProject,
      entitiesPathInModule
    );
    const entitiesDirData = await fs.readdir(entitiesDirPath);
    const entities: string[] = [];
    const migrationsPath = path.join(
      projectRootPath,
      modulePathInProject,
      migrationsPathInModule
    );
    const moduleConfig = data[moduleName] as AppConfigDataRDB;
    const subscribers: string[] = [];
    for (const i in entitiesDirData) {
      const entityName = entitiesDirData[i];
      if (entityName.match(regExps.base)) {
        continue;
      }
      const entityFolderPath = path.join(entitiesDirPath, entityName);
      const entityFolderChildItemStat = await fs.lstat(entityFolderPath);
      if (!entityFolderChildItemStat.isDirectory()) {
        continue;
      }
      const entityFolderData = await fs.readdir(entityFolderPath);
      for (const j in entityFolderData) {
        const entityFolderFileName = entityFolderData[j];
        if (entityFolderFileName.match(regExps.entity)) {
          entities.push(path.join(entityFolderPath, entityFolderFileName));
          continue;
        }
        if (entityFolderFileName.match(regExps.sub)) {
          subscribers.push(path.join(entityFolderPath, entityFolderFileName));
        }
      }
    }
    // write the ORM Config file
    const ormconfigMigrations: string[] = [`${migrationsPath}/**/*.ts`];
    if (seedsPathInModule) {
      const baseSeedsPath = path.join(
        projectRootPath,
        modulePathInProject,
        seedsPathInModule
      );
      ormconfigMigrations.push(`${baseSeedsPath}/common/**/*.ts`);
    }
    await fs.writeFile(
      path.join(projectRootPath, `ormconfig-${moduleName}-${environment}.json`),
      JSON.stringify(
        ld.merge({}, data[moduleName], {
          cli: {
            migrationsDir: migrationsPath
          },
          entities: [...entities],
          migrations: ormconfigMigrations,
          name: moduleConfig.connectionName,
          synchronize: moduleConfig.type === RDBType.Aurora,
          subscribers: [...subscribers],
          type: typeORMTypesByRDBType[moduleConfig.type] || moduleConfig.type,
          ...moduleConfig.typeormExtraOptions
        })
      )
    );
    // write the Datasource file
    const entitiesPathInProject = path
      .join(
        modulePathInProject,
        entitiesPathInModule,
        `${moduleName}.entities.js`
      )
      .replace('src/', 'dist/');
    await fs.writeFile(
      path.join(projectRootPath, `datasource-${moduleName}-${environment}.js`),
      "import { loadDynamicModules } from '@node-c/core';\n" +
        '\n' +
        "import { DataSource } from 'typeorm';\n" +
        '\n' +
        `import * as FolderData from './${entitiesPathInProject}';\n` +
        '\n' +
        'const { entities } = loadDynamicModules(FolderData);\n' +
        '\n' +
        'export default new DataSource({\n' +
        `  database: '${moduleConfig.database}',\n` +
        '  entities,\n' +
        `  host: '${moduleConfig.host}',\n` +
        '  logging: false,\n' +
        `  migrations: [${ormconfigMigrations
          .map(
            (item) =>
              `'${item.replace(projectRootPath.replace(regExps.trailingSlash, ''), '.').replace('src/', 'dist/').replace(regExps.trailingTs, '.js')}'`
          )
          .join(', ')}],\n` +
        // `  name: '${moduleConfig.connectionName}',\n` +
        `  password: '${moduleConfig.password}',\n` +
        `  port: ${moduleConfig.port},\n` +
        '  subscribers: [],\n' +
        `  synchronize: ${moduleConfig.type === RDBType.Aurora},\n` +
        `  type: '${typeORMTypesByRDBType[moduleConfig.type] || moduleConfig.type}',\n` +
        `  username: '${moduleConfig.user}'\n` +
        '});\n'
    );
  }

  protected static getModuleNamesByCategoryAndType(
    envVars: Record<string, unknown>,
    envKeys: AppConfigFromEnvKeys
  ): Record<string, Record<string, string[]>> {
    const moduleNamesByCategoryAndType: Record<
      string,
      Record<string, string[]>
    > = {};
    const moduleTypesRegex = new RegExp(
      `^((${Object.keys(envKeys).join(')|(')}))_`
    );
    for (const envKey in envVars) {
      const [, moduleCategory] = envKey.match(moduleTypesRegex) || [];
      if (!moduleCategory) {
        continue;
      }
      const [, moduleName] =
        envKey.match(new RegExp(`^${moduleCategory}_(.+)_MODULE_TYPE$`)) || [];
      if (!moduleName) {
        continue;
      }
      const moduleType = envVars[envKey];
      if (
        typeof moduleType !== 'string' ||
        !(moduleType in envKeys[moduleCategory])
      ) {
        continue;
      }
      if (!(moduleCategory in moduleNamesByCategoryAndType)) {
        moduleNamesByCategoryAndType[moduleCategory] = {};
      }
      if (!(moduleType in moduleNamesByCategoryAndType[moduleCategory])) {
        moduleNamesByCategoryAndType[moduleCategory][moduleType] = [];
      }
      moduleNamesByCategoryAndType[moduleCategory][moduleType].push(moduleName);
    }
    return moduleNamesByCategoryAndType;
  }

  // TODO: logging about invalid config values
  static async loadConfig<
    AppConfigToLoad extends AppConfigDefault = AppConfigDefault
  >(
    appConfigs: LoadConfigAppConfigs,
    options?: LoadConfigOptions
  ): Promise<AppConfigToLoad> {
    const { useEnvFile, useEnvFileWithPriority, ...optionsData } =
      options || ({} as LoadConfigOptions);
    const envKeys = optionsData.envKeys || APP_CONFIG_FROM_ENV_KEYS_DEFAULT;
    const envKeysParentNames =
      optionsData.envKeysParentNames ||
      APP_CONFIG_FROM_ENV_KEYS_PARENT_NAMES_DEFAULT;
    const envName =
      optionsData.envName ||
      (env.NODE_ENV as AppEnvironment) ||
      AppEnvironment.Local;
    const config = ld.merge(
      appConfigs.appConfigCommon,
      appConfigs[
        `appConfigProfile${envName.charAt(0).toUpperCase()}${envName.substring(
          1,
          envName.length
        )}` as keyof typeof appConfigs
      ]
    ) as AppConfigToLoad;
    config.general.environment = envName;
    const envVars = await ConfigProviderService.loadEnvVars({
      envName,
      projectRootPath: config.general.projectRootPath,
      useEnvFile,
      useEnvFileWithPriority
    });
    const moduleNamesByCategoryAndType =
      ConfigProviderService.getModuleNamesByCategoryAndType(envVars, envKeys);
    // second pass - actually go through the env vars and populate them in the config accordingly
    for (const moduleCategory in moduleNamesByCategoryAndType) {
      const { children: moduleConfigKeysForCategory, name: categoryConfigKey } =
        envKeysParentNames[moduleCategory];
      const moduleFieldsForCategory =
        envKeys[moduleCategory as keyof typeof envKeys];
      const moduleNamesByType = moduleNamesByCategoryAndType[moduleCategory];
      for (const moduleType in moduleNamesByType) {
        const moduleFieldsForType = moduleFieldsForCategory[
          moduleType as keyof typeof moduleFieldsForCategory
        ] as Record<string, string>;
        const moduleNames = moduleNamesByType[moduleType];
        moduleNames.forEach((moduleName) => {
          const moduleConfigKey = moduleConfigKeysForCategory[moduleName];
          for (const fieldName in moduleFieldsForType) {
            const configKey = `${categoryConfigKey}.${moduleConfigKey}.${moduleFieldsForType[fieldName]}`;
            const envKey = `${moduleCategory}_${moduleName}_${fieldName}`;
            const envValue = envVars[envKey];
            if (typeof envValue === 'undefined') {
              continue;
            }
            setNested(config, configKey, envVars[envKey]);
          }
        });
      }
    }
    return config;
  }

  protected static async loadEnvVars(data: {
    envName: string;
    projectRootPath: string;
    useEnvFile?: boolean;
    useEnvFileWithPriority?: boolean;
  }): Promise<Record<string, unknown>> {
    const { envName, projectRootPath, useEnvFile, useEnvFileWithPriority } =
      data;
    if (!useEnvFile) {
      return env;
    }
    // populate the data from the .env file into the config object
    const envVarsFromFile = dotenv.parse(
      (
        await fs.readFile(
          path.join(projectRootPath, `envFiles/.${envName}.env`)
        )
      ).toString()
    );
    if (useEnvFileWithPriority) {
      return ld.merge(env, envVarsFromFile);
    }
    return ld.merge(envVarsFromFile, env);
  }
}
