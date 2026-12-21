/* oxlint-disable eslint/no-console -- No other way before the logger service is initialized. */
import process from 'node:process';

import { NodeCApp } from '@node-c/core';

import { AppModule, AppModuleBase } from './app.module.js';
import { Constants } from './common/definitions/common.constants.js';

async function start(): Promise<void> {
  try {
    await NodeCApp.start([AppModule], {
      apiModulesOptions: [
        { appModuleIndex: 0, apiModuleName: Constants.API_TASKS_MODULE_NAME }
      ],
      generateOrmConfig: true,
      loadConfigOptions: AppModuleBase.configProviderModuleRegisterOptions
    });
    console.info('App started.');
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}

void start();
