import { Injectable } from '@nestjs/common';

import { IAMAuthenticationOAuth2ConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationOktaNoRedirectConsumerUserFields } from './authenticationOktaNoRedirectConsumer.definitions.js';

@Injectable()
export class DomainCoursePlatformFederatedAuthenticationOktaNoRedirectConsumerService extends IAMAuthenticationOAuth2ConsumerService<
  DomainCoursePlatformFederatedAuthenticationOktaNoRedirectConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationOktaNoRedirectConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_OKTA_NO_REDIRECT_SERVICE_NAME
    );
  }
}
