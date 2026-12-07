import { Inject, Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';
import { IAMAuthenticationManagerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationOktaConsumerService } from '../authenticationOktaConsumer/authenticationOktaConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalConsumerService } from '../authenticationUserLocalConsumer/authenticationUserLocalConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalGetConsumerService } from '../authenticationUserLocalGetConsumer/authenticationUserLocalGetConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalNoBaseUrlConsumerService } from '../authenticationUserLocalNoBaseUrlConsumer/authenticationUserLocalNoBaseUrlConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalUnreachableConsumerService } from '../authenticationUserLocalUnreachableConsumer/authenticationUserLocalUnreachableConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerService } from '../authenticationUserLocalWrongIdSecretConsumer/authenticationUserLocalWrongIdSecretConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerService } from '../authenticationUserLocalWrongSecretConsumer/authenticationUserLocalWrongSecretConsumer.service.js';
import { DomainCoursePlatformFederatedTokenManagerService } from '../tokenManager/tokenManager.service.js';

@Injectable()
export class DomainCoursePlatformFederatedAuthenticationManagerService extends IAMAuthenticationManagerService {
  // oxlint-disable-next-line eslint/max-params -- DI.
  constructor(
    protected authenticationOktaConsumerService: DomainCoursePlatformFederatedAuthenticationOktaConsumerService,
    protected authenticationUserLocalConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalConsumerService,
    protected authenticationUserLocalGetConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalGetConsumerService,
    protected authenticationUserLocalNoBaseUrlConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalNoBaseUrlConsumerService,
    protected authenticationUserLocalUnreachableConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalUnreachableConsumerService,
    protected authenticationUserLocalWrongIdSecretConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerService,
    protected authenticationUserLocalWrongSecretConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerService,
    configProvider: ConfigProviderService,
    logger: LoggerService,
    @Inject(CoreConstants.DOMAIN_MODULE_NAME)
    moduleName: string,
    tokenManager: DomainCoursePlatformFederatedTokenManagerService
  ) {
    super(
      {
        [Constants.DOMAIN_COURSE_PLATFORM_AUTH_OKTA_SERVICE_NAME]:
          authenticationOktaConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_GET_SERVICE_NAME]:
          authenticationUserLocalGetConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_NO_BASE_URL_SERVICE_NAME]:
          authenticationUserLocalNoBaseUrlConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_SERVICE_NAME]:
          authenticationUserLocalConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_UNREACHABLE_SERVICE_NAME]:
          authenticationUserLocalUnreachableConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_WRONG_ID_SECRET_SERVICE_NAME]:
          authenticationUserLocalWrongIdSecretConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_WRONG_SECRET_SERVICE_NAME]:
          authenticationUserLocalWrongSecretConsumerService
      },
      configProvider,
      logger,
      moduleName,
      undefined,
      undefined,
      tokenManager
    );
  }
}
