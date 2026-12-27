import { Injectable } from '@nestjs/common';

import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalRenewalWithoutTokensConsumerUserFields } from './authenticationUserLocalRenewalWithoutTokensConsumer.definitions.js';

@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalRenewalWithoutTokensConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalRenewalWithoutTokensConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalRenewalWithoutTokensConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_RENEWAL_WITHOUT_TOKENS_SERVICE_NAME
    );
  }
}
