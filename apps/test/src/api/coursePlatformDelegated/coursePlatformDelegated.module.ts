import { Module } from '@nestjs/common';

import { Constants as NodeCAPICommonConstants } from '@node-c/api-common';
import {
  HTTPAPIModule as BaseHTTPAPIModule,
  type HTTPAPIModuleOptions,
  Constants as NodeCAPIHTTPConstants
} from '@node-c/api-http';
import { Constants as NodeCDomainIAMConstants } from '@node-c/domain-iam';

import { Constants } from '../../common/definitions/common.constants.js';
import { DomainIAMAuthenticationManagerService } from '../../domain/iam/services/authenticationManager/authenticationManager.service.js';
import { DomainIAMAuthorizationService } from '../../domain/iam/services/authorization/authorization.service.js';
import { DomainIAMTokenManagerService } from '../../domain/iam/services/tokenManager/tokenManager.service.js';
import * as FolderData from './controllers/coursePlatformDelegated.controllers.js';

@Module({})
export class APICoursePlatformDelegatedModule extends BaseHTTPAPIModule {
  static readonly moduleOptions: HTTPAPIModuleOptions = {
    folderData: FolderData,
    moduleClass: APICoursePlatformDelegatedModule,
    moduleName: Constants.API_COURSE_PLATFORM_DELEGATED_MODULE_NAME,
    providers: [
      {
        provide: NodeCDomainIAMConstants.ACCESS_CONTROL_MODULE_NAME,
        useValue: Constants.API_COURSE_PLATFORM_MODULE_NAME
      },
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
        provide:
          NodeCAPIHTTPConstants.AUTHORIZATION_MIDDLEWARE_TOKEN_MANAGER_SERVICE,
        useExisting: DomainIAMTokenManagerService
      }
    ]
  };
}
