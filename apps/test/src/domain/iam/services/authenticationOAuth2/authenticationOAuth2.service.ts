import { Injectable } from '@nestjs/common';

import { IAMAuthenticationOAuth2Service } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainIAMAuthenticationOAuth2UserFields } from './authenticationOAuth2.definitions.js';

@Injectable()
export class DomainIAMAuthenticationOAuth2Service extends IAMAuthenticationOAuth2Service<
  DomainIAMAuthenticationOAuth2UserFields,
  DomainIAMAuthenticationOAuth2UserFields
> {
  constructor() {
    super(Constants.DOMAIN_IAM_AUTH_OAUTH2_SERVICE_NAME);
  }
}
