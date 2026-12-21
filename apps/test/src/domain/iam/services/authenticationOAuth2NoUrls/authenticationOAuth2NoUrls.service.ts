import { Injectable } from '@nestjs/common';

import { IAMAuthenticationOktaService } from '@node-c/domain-iam-okta';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainIAMAuthenticationOAuth2NoUrlsUserFields } from './authenticationOAuth2NoUrls.definitions.js';

@Injectable()
export class DomainIAMAuthenticationOAuth2NoUrlsService extends IAMAuthenticationOktaService<
  DomainIAMAuthenticationOAuth2NoUrlsUserFields,
  DomainIAMAuthenticationOAuth2NoUrlsUserFields
> {
  constructor() {
    super(Constants.DOMAIN_IAM_AUTH_OAUTH2_NO_URLS_SERVICE_NAME);
  }
}
