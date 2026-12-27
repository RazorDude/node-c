import { Injectable } from '@nestjs/common';

import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalCreateUserConsumerUserFields } from './authenticationUserLocalCreateUserConsumer.definitions.js';

// exists only for the e2e test of a completion step that creates users in a domain without a users service
@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalCreateUserConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalCreateUserConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalCreateUserConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_CREATE_USER_SERVICE_NAME
    );
  }
}
