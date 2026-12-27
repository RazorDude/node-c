import { Module } from '@nestjs/common';

import {
  HTTPAPIModule as BaseHTTPAPIModule,
  type HTTPAPIModuleOptions
} from '@node-c/api-http';

import { Constants } from '../../common/definitions/common.constants.js';
import * as FolderData from './controllers/authMock.controllers.js';

// a mock of the Okta API, of an authenticator app and of a Node-C provider app, used by the Okta and TOTP logins and the federated renewals in the e2e tests
@Module({})
export class APIAuthMockModule extends BaseHTTPAPIModule {
  static readonly moduleOptions: HTTPAPIModuleOptions = {
    controllers: [],
    folderData: FolderData,
    moduleClass: APIAuthMockModule,
    moduleName: Constants.API_AUTH_MOCK_MODULE_NAME
  };
}
