import { Injectable } from '@nestjs/common';

import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalConsumerUserFields } from './authenticationUserLocalConsumer.definitions.js';

/**
 * User & Password Auth via another Node-C service that acts as the provider.
 * User data from: provider
 * Internal tokens from: provider
 * External tokens from: provider
 * Authentication happens in: provider
 */
@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_SERVICE_NAME
    );
  }
}
