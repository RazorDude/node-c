import { Injectable } from '@nestjs/common';

import { IAMAuthenticationManagerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationOktaConsumerService } from '../authenticationOktaConsumer/authenticationOktaConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationOktaNoRedirectConsumerService } from '../authenticationOktaNoRedirectConsumer/authenticationOktaNoRedirectConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalConsumerService } from '../authenticationUserLocalConsumer/authenticationUserLocalConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalCreateUserConsumerService } from '../authenticationUserLocalCreateUserConsumer/authenticationUserLocalCreateUserConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalFindUserBeforeAuthConsumerService } from '../authenticationUserLocalFindUserBeforeAuthConsumer/authenticationUserLocalFindUserBeforeAuthConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalGetConsumerService } from '../authenticationUserLocalGetConsumer/authenticationUserLocalGetConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalNoBaseUrlConsumerService } from '../authenticationUserLocalNoBaseUrlConsumer/authenticationUserLocalNoBaseUrlConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalUnreachableConsumerService } from '../authenticationUserLocalUnreachableConsumer/authenticationUserLocalUnreachableConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalWithoutUserDataConsumerService } from '../authenticationUserLocalWithoutUserDataConsumer/authenticationUserLocalWithoutUserDataConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerService } from '../authenticationUserLocalWrongIdSecretConsumer/authenticationUserLocalWrongIdSecretConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerService } from '../authenticationUserLocalWrongSecretConsumer/authenticationUserLocalWrongSecretConsumer.service.js';
import { DomainCoursePlatformFederatedTokenManagerService } from '../tokenManager/tokenManager.service.js';

@Injectable()
export class DomainCoursePlatformFederatedAuthenticationManagerService extends IAMAuthenticationManagerService {
  // oxlint-disable-next-line eslint/max-params -- DI.
  constructor(
    protected authenticationOktaConsumerService: DomainCoursePlatformFederatedAuthenticationOktaConsumerService,
    protected authenticationOktaNoRedirectConsumerService: DomainCoursePlatformFederatedAuthenticationOktaNoRedirectConsumerService,
    protected authenticationUserLocalConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalConsumerService,
    protected authenticationUserLocalCreateUserConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalCreateUserConsumerService,
    protected authenticationUserLocalFindUserBeforeAuthConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalFindUserBeforeAuthConsumerService,
    protected authenticationUserLocalGetConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalGetConsumerService,
    protected authenticationUserLocalNoBaseUrlConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalNoBaseUrlConsumerService,
    protected authenticationUserLocalUnreachableConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalUnreachableConsumerService,
    protected authenticationUserLocalWithoutUserDataConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalWithoutUserDataConsumerService,
    protected authenticationUserLocalWrongIdSecretConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerService,
    protected authenticationUserLocalWrongSecretConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerService,
    tokenManager: DomainCoursePlatformFederatedTokenManagerService
  ) {
    super(
      {
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_OKTA_NO_REDIRECT_SERVICE_NAME]:
          authenticationOktaNoRedirectConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_OKTA_SERVICE_NAME]:
          authenticationOktaConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_CREATE_USER_SERVICE_NAME]:
          authenticationUserLocalCreateUserConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_FIND_USER_BEFORE_AUTH_SERVICE_NAME]:
          authenticationUserLocalFindUserBeforeAuthConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_GET_SERVICE_NAME]:
          authenticationUserLocalGetConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_NO_BASE_URL_SERVICE_NAME]:
          authenticationUserLocalNoBaseUrlConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_SERVICE_NAME]:
          authenticationUserLocalConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_UNREACHABLE_SERVICE_NAME]:
          authenticationUserLocalUnreachableConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_WITHOUT_USER_DATA_SERVICE_NAME]:
          authenticationUserLocalWithoutUserDataConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_WRONG_ID_SECRET_SERVICE_NAME]:
          authenticationUserLocalWrongIdSecretConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_WRONG_SECRET_SERVICE_NAME]:
          authenticationUserLocalWrongSecretConsumerService
      },
      undefined,
      undefined,
      tokenManager
    );
  }
}
