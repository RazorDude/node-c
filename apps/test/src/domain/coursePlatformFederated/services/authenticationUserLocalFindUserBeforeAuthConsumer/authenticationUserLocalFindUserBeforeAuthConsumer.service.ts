import { Injectable } from '@nestjs/common';

import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalFindUserBeforeAuthConsumerUserFields } from './authenticationUserLocalFindUserBeforeAuthConsumer.definitions.js';

// exists only for the e2e test of an initiation step that searches for the user in a domain without a users service
@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalFindUserBeforeAuthConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalFindUserBeforeAuthConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalFindUserBeforeAuthConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_FIND_USER_BEFORE_AUTH_SERVICE_NAME
    );
  }
}
