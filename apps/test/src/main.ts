/* oxlint-disable eslint/no-console -- No other way before the logger service is initialized. */
import process from 'node:process';

import { INestApplication } from '@nestjs/common';

import { NodeCApp } from '@node-c/core';

import {
  AppModuleAuthMock,
  AppModuleBase,
  AppModuleCoursePlatformDelegated,
  AppModuleCoursePlatformFederated,
  AppModuleCoursePlatformMembers,
  AppModuleCoursePlatformStandalone,
  AppModuleSSO
} from './app.module.js';
import { Constants } from './common/definitions/common.constants.js';

async function closeApps(apps: INestApplication[]): Promise<void> {
  try {
    await Promise.all(apps.map((app) => app.close()));
  } catch (error) {
    console.error(error);
  }
  process.exit(0);
}

async function start(): Promise<void> {
  try {
    const apps = await NodeCApp.start(
      [
        AppModuleCoursePlatformDelegated,
        AppModuleCoursePlatformFederated,
        AppModuleCoursePlatformStandalone,
        AppModuleSSO,
        AppModuleAuthMock,
        AppModuleCoursePlatformMembers
      ],
      {
        apiModulesOptions: [
          {
            appModuleIndex: 0,
            apiModuleName: Constants.API_COURSE_PLATFORM_DELEGATED_MODULE_NAME
          },
          {
            appModuleIndex: 1,
            apiModuleName: Constants.API_COURSE_PLATFORM_FEDERATED_MODULE_NAME
          },
          {
            appModuleIndex: 2,
            apiModuleName: Constants.API_COURSE_PLATFORM_STANDALONE_MODULE_NAME
          },
          { appModuleIndex: 3, apiModuleName: Constants.API_SSO_MODULE_NAME },
          {
            appModuleIndex: 4,
            apiModuleName: Constants.API_AUTH_MOCK_MODULE_NAME
          },
          {
            appModuleIndex: 5,
            apiModuleName: Constants.API_COURSE_PLATFORM_MEMBERS_MODULE_NAME
          }
        ],
        generateOrmConfig: true,
        loadConfigOptions: AppModuleBase.configProviderModuleRegisterOptions
      }
    );
    // closing the apps on kill -INT (e.g. from the e2e teardown) lets V8 write the NODE_V8_COVERAGE data before the exit
    process.once('SIGINT', () => void closeApps(apps));
    console.info('App started.');
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}

void start();
