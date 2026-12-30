import { Module } from '@nestjs/common';

import { Constants as NodeCAPICommonConstants } from '@node-c/api-common';
import {
  HTTPAPIModule as BaseHTTPAPIModule,
  type HTTPAPIModuleOptions,
  Constants as NodeCAPIHTTPConstants
} from '@node-c/api-http';
import { Constants as NodeCDomainIAMConstants } from '@node-c/domain-iam';

import { Constants } from '../../common/definitions/common.constants.js';
import { DomainCoursePlatformMembersAuthenticationManagerService } from '../../domain/coursePlatformMembers/services/authenticationManager/authenticationManager.service.js';
import { DomainCoursePlatformMembersAuthorizationService } from '../../domain/coursePlatformMembers/services/authorization/authorization.service.js';
import { DomainCoursePlatformMembersTokenManagerService } from '../../domain/coursePlatformMembers/services/tokenManager/tokenManager.service.js';
import * as FolderData from './controllers/coursePlatformMembers.controllers.js';

@Module({})
export class APICoursePlatformMembersModule extends BaseHTTPAPIModule {
  static readonly moduleOptions: HTTPAPIModuleOptions = {
    folderData: FolderData,
    moduleClass: APICoursePlatformMembersModule,
    moduleName: Constants.API_COURSE_PLATFORM_MEMBERS_MODULE_NAME,
    providers: [
      {
        provide: NodeCDomainIAMConstants.ACCESS_CONTROL_MODULE_NAME,
        useValue: Constants.API_COURSE_PLATFORM_MEMBERS_MODULE_NAME
      },
      {
        provide: NodeCAPICommonConstants.API_MODULE_AUTHORIZATION_SERVICE,
        useExisting: DomainCoursePlatformMembersAuthorizationService
      },
      {
        provide:
          NodeCAPICommonConstants.API_MODULE_AUTHENTICATION_MANAGER_SERVICE,
        useExisting: DomainCoursePlatformMembersAuthenticationManagerService
      },
      {
        provide:
          NodeCAPIHTTPConstants.AUTHORIZATION_MIDDLEWARE_TOKEN_MANAGER_SERVICE,
        useExisting: DomainCoursePlatformMembersTokenManagerService
      }
    ]
  };
}
