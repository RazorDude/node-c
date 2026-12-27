import { Injectable } from '@nestjs/common';

import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerUserFields } from './authenticationUserLocalWrongSecretConsumer.definitions.js';

// exists only for the e2e test of a failed signature check of the provider's tokens, so it's configured with a wrong secret
@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_WRONG_SECRET_SERVICE_NAME
    );
  }
}
