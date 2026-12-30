import { Injectable } from '@nestjs/common';

import { IAMAuthenticationOktaService } from '@node-c/domain-iam-okta';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainIAMAuthenticationOAuth2NoLocalVerificationUserFields } from './authenticationOAuth2NoLocalVerification.definitions.js';

@Injectable()
export class DomainIAMAuthenticationOAuth2NoLocalVerificationService extends IAMAuthenticationOktaService<
  DomainIAMAuthenticationOAuth2NoLocalVerificationUserFields,
  DomainIAMAuthenticationOAuth2NoLocalVerificationUserFields
> {
  constructor() {
    super(Constants.DOMAIN_IAM_AUTH_OAUTH2_NO_LOCAL_VERIFICATION_SERVICE_NAME);
  }
}
