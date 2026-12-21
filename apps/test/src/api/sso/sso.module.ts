import { Module } from '@nestjs/common';

import { Constants as NodeCAPICommonConstants } from '@node-c/api-common';
import {
  HTTPAPIModule as BaseHTTPAPIModule,
  type HTTPAPIModuleOptions,
  Constants as NodeCConstants
} from '@node-c/api-http';

import { Constants } from '../../common/definitions/common.constants.js';
import { DomainIAMAuthenticationManagerService } from '../../domain/iam/services/authenticationManager/authenticationManager.service.js';
import { DomainIAMAuthorizationService } from '../../domain/iam/services/authorization/authorization.service.js';
import { DomainIAMTokenManagerService } from '../../domain/iam/services/tokenManager/tokenManager.service.js';
import * as FolderData from './controllers/sso.controllers.js';

@Module({})
export class APISSOModule extends BaseHTTPAPIModule {
  static readonly moduleOptions: HTTPAPIModuleOptions = {
    folderData: FolderData,
    moduleClass: APISSOModule,
    moduleName: Constants.API_SSO_MODULE_NAME,
    providers: [
      {
        provide: NodeCAPICommonConstants.API_MODULE_AUTHORIZATION_SERVICE,
        useExisting: DomainIAMAuthorizationService
      },
      {
        provide:
          NodeCAPICommonConstants.API_MODULE_AUTHENTICATION_MANAGER_SERVICE,
        useExisting: DomainIAMAuthenticationManagerService
      },
      {
        provide: NodeCConstants.AUTHORIZATION_MIDDLEWARE_TOKEN_MANAGER_SERVICE,
        useExisting: DomainIAMTokenManagerService
      }
    ]
  };
}
