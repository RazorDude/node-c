import { Injectable } from '@nestjs/common';

import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerUserFields } from './authenticationUserLocalWrongIdSecretConsumer.definitions.js';

// exists only for the e2e test of a failed signature check of the provider's id token, so it's configured with a wrong id secret
@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_WRONG_ID_SECRET_SERVICE_NAME
    );
  }
}
