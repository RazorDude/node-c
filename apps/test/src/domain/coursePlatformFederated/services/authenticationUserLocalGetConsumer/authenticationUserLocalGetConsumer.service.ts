import { Injectable } from '@nestjs/common';

import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalGetConsumerUserFields } from './authenticationUserLocalGetConsumer.definitions.js';

@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalGetConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalGetConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalGetConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_GET_SERVICE_NAME
    );
  }
}
