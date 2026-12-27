import { Injectable } from '@nestjs/common';

import { IAMAuthenticationOAuth2ConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationOktaConsumerUserFields } from './authenticationOktaConsumer.definitions.js';

/**
 * Okta OIDC Auth via another Node-C service that acts as the provider.
 * User data from: provider
 * Internal tokens from: provider
 * External tokens from: provider
 * Authentication happens in: provider
 */
@Injectable()
export class DomainCoursePlatformFederatedAuthenticationOktaConsumerService extends IAMAuthenticationOAuth2ConsumerService<
  DomainCoursePlatformFederatedAuthenticationOktaConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationOktaConsumerUserFields
> {
  constructor() {
    super(Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_OKTA_SERVICE_NAME);
  }
}
