import { Injectable } from '@nestjs/common';

import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalNoBaseUrlConsumerUserFields } from './authenticationUserLocalNoBaseUrlConsumer.definitions.js';

@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalNoBaseUrlConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalNoBaseUrlConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalNoBaseUrlConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_NO_BASE_URL_SERVICE_NAME
    );
  }
}
