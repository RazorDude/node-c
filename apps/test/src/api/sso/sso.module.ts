import { type MiddlewareConsumer, Module } from '@nestjs/common';

import {
  HTTPAPIModule as BaseHTTPAPIModule,
  type HTTPAPIModuleOptions,
  Constants as NodeCConstants
} from '@node-c/api-http';

import express from 'express';

import { Constants } from '../../common/definitions/common.constants.js';
import { DomainIAMAuthenticationManagerService } from '../../domain/iam/services/authenticationManager/authenticationManager.service.js';
import { DomainIAMAuthorizationService } from '../../domain/iam/services/authorization/authorization.service.js';
import * as FolderData from './controllers/sso.controllers.js';

@Module({})
export class APISSOModule extends BaseHTTPAPIModule {
  static readonly moduleOptions: HTTPAPIModuleOptions = {
    folderData: FolderData,
    moduleClass: APISSOModule,
    moduleName: Constants.API_SSO_MODULE_NAME,
    providers: [
      {
        provide: NodeCConstants.API_MODULE_AUTHORIZATION_SERVICE,
        useExisting: DomainIAMAuthorizationService
      },
      {
        provide:
          NodeCConstants.AUTHORIZATION_MIDDLEWARE_AUTHENTICATION_MANAGER_SERVICE,
        useExisting: DomainIAMAuthenticationManagerService
      },
      {
        provide: NodeCConstants.AUTHORIZATION_MIDDLEWARE_TOKEN_MANAGER_SERVICE,
        useExisting: Constants.DOMAIN_IAM_TOKEN_MANAGER_SERVICE_INJECTION_TOKEN
      }
    ]
  };

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(express.text()).forRoutes('*');
    super.configure(consumer);
  }
}
