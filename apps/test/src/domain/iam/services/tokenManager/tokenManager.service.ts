import { Injectable } from '@nestjs/common';

import { IAMTokenManagerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataCacheAuthToken } from '../../../../data/cacheAuth/entities/tokens/tokens.entity.js';
import { DomainIAMAuthenticationOAuth2NoLocalVerificationService } from '../authenticationOAuth2NoLocalVerification/authenticationOAuth2NoLocalVerification.service.js';
import { DomainIAMAuthenticationOAuth2NoRedirectService } from '../authenticationOAuth2NoRedirect/authenticationOAuth2NoRedirect.service.js';
import { DomainIAMAuthenticationOAuth2NoScopeService } from '../authenticationOAuth2NoScope/authenticationOAuth2NoScope.service.js';
import { DomainIAMAuthenticationOAuth2NoUrlsService } from '../authenticationOAuth2NoUrls/authenticationOAuth2NoUrls.service.js';
import { DomainIAMAuthenticationOktaService } from '../authenticationOkta/authenticationOkta.service.js';
import { DomainIAMAuthenticationPassthroughService } from '../authenticationPassthrough/authenticationPassthrough.service.js';
import { DomainIAMAuthenticationUserLocalService } from '../authenticationUserLocal/authenticationUserLocal.service.js';
import { DomainIAMTokensService } from '../tokens/tokens.service.js';

@Injectable()
export class DomainIAMTokenManagerService extends IAMTokenManagerService<DataCacheAuthToken> {
  // oxlint-disable-next-line eslint/max-params -- DI.
  constructor(
    protected authenticationOAuth2NoLocalVerificationService: DomainIAMAuthenticationOAuth2NoLocalVerificationService,
    protected authenticationOAuth2NoRedirectService: DomainIAMAuthenticationOAuth2NoRedirectService,
    protected authenticationOAuth2NoScopeService: DomainIAMAuthenticationOAuth2NoScopeService,
    protected authenticationOAuth2NoUrlsService: DomainIAMAuthenticationOAuth2NoUrlsService,
    protected authenticationOktaService: DomainIAMAuthenticationOktaService,
    protected authenticationPassthroughService: DomainIAMAuthenticationPassthroughService,
    protected authenticationUserLocalService: DomainIAMAuthenticationUserLocalService,
    domainTokensEntityService: DomainIAMTokensService
  ) {
    super(
      {
        [Constants.DOMAIN_IAM_AUTH_OAUTH2_NO_LOCAL_VERIFICATION_SERVICE_NAME]:
          authenticationOAuth2NoLocalVerificationService,
        [Constants.DOMAIN_IAM_AUTH_OAUTH2_NO_REDIRECT_SERVICE_NAME]:
          authenticationOAuth2NoRedirectService,
        [Constants.DOMAIN_IAM_AUTH_OAUTH2_NO_SCOPE_SERVICE_NAME]:
          authenticationOAuth2NoScopeService,
        [Constants.DOMAIN_IAM_AUTH_OAUTH2_NO_URLS_SERVICE_NAME]:
          authenticationOAuth2NoUrlsService,
        [Constants.DOMAIN_IAM_AUTH_OKTA_SERVICE_NAME]:
          authenticationOktaService,
        [Constants.DOMAIN_IAM_AUTH_PASSTHROUGH_SERVICE_NAME]:
          authenticationPassthroughService,
        [Constants.DOMAIN_IAM_AUTH_USER_LOCAL_SERVICE_NAME]:
          authenticationUserLocalService
      },
      domainTokensEntityService
    );
  }
}
