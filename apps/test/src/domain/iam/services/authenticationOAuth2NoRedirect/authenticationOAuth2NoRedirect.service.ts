import { Inject, Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';
import { IAMAuthenticationOktaService } from '@node-c/domain-iam-okta';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainIAMAuthenticationOAuth2NoRedirectUserFields } from './authenticationOAuth2NoRedirect.definitions.js';

@Injectable()
export class DomainIAMAuthenticationOAuth2NoRedirectService extends IAMAuthenticationOktaService<
  DomainIAMAuthenticationOAuth2NoRedirectUserFields,
  DomainIAMAuthenticationOAuth2NoRedirectUserFields
> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    @Inject(CoreConstants.DOMAIN_MODULE_NAME)
    moduleName: string
  ) {
    super(
      configProvider,
      logger,
      moduleName,
      Constants.DOMAIN_IAM_AUTH_OAUTH2_NO_REDIRECT_SERVICE_NAME
    );
  }
}
