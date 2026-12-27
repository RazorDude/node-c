import { Global, Module } from '@nestjs/common';

import {
  Constants as NodeCCoreConstants,
  loadDynamicModules
} from '@node-c/core';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './services/authMock.services.js';

const { services } = loadDynamicModules(FolderData);

/**
 * A mock of the Okta API's OAuth2 flow, used as the Okta provider of the IAM domain module in the e2e tests, and of an
 * authenticator app, used for the TOTP MFA codes, and of a Node-C provider app, used for the federated app's renewals.
 */
@Global()
@Module({
  providers: [
    {
      provide: NodeCCoreConstants.DOMAIN_MODULE_NAME,
      useValue: Constants.DOMAIN_AUTH_MOCK_MODULE_NAME
    },
    ...services!
  ],
  exports: [...services!]
})
export class DomainAuthMockModule {}
