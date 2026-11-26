import { Inject, Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';
import { IAMAuthenticationManagerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataCacheAuthUserStepDataItemsEntityService } from '../../../../data/cacheAuth/entities/userStepDataItems/userStepDataItems.service.js';
import { DataDBUsersDataEntityServiceData } from '../../../../data/db/entities/users/users.definitions.js';
import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';

import { DomainIAMAuthenticationOAuth2Service } from '../authenticationOAuth2/authenticationOAuth2.service.js';
import { DomainIAMAuthenticationOAuth2NoRedirectService } from '../authenticationOAuth2NoRedirect/authenticationOAuth2NoRedirect.service.js';
import { DomainIAMAuthenticationOAuth2NoScopeService } from '../authenticationOAuth2NoScope/authenticationOAuth2NoScope.service.js';
import { DomainIAMAuthenticationOAuth2NoUrlsService } from '../authenticationOAuth2NoUrls/authenticationOAuth2NoUrls.service.js';
import { DomainIAMAuthenticationOktaService } from '../authenticationOkta/authenticationOkta.service.js';
import { DomainIAMAuthenticationPassthroughService } from '../authenticationPassthrough/authenticationPassthrough.service.js';
import { DomainIAMAuthenticationUserLocalService } from '../authenticationUserLocal/authenticationUserLocal.service.js';
import { DomainIAMTokenManagerService } from '../tokenManager/tokenManager.service.js';
import { DomainIAMUsersDomainEntityServiceData } from '../users/users.definitions.js';
import { DomainIAMUsersService } from '../users/users.service.js';

@Injectable()
export class DomainIAMAuthenticationManagerService extends IAMAuthenticationManagerService<
  DataDBUser,
  DomainIAMUsersDomainEntityServiceData<DataDBUser>,
  DataDBUsersDataEntityServiceData<DataDBUser>
> {
  // oxlint-disable-next-line eslint/max-params -- DI.
  constructor(
    protected authenticationOAuth2Service: DomainIAMAuthenticationOAuth2Service,
    protected authenticationOAuth2NoRedirectService: DomainIAMAuthenticationOAuth2NoRedirectService,
    protected authenticationOAuth2NoScopeService: DomainIAMAuthenticationOAuth2NoScopeService,
    protected authenticationOAuth2NoUrlsService: DomainIAMAuthenticationOAuth2NoUrlsService,
    protected authenticationOktaService: DomainIAMAuthenticationOktaService,
    protected authenticationPassthroughService: DomainIAMAuthenticationPassthroughService,
    protected authenticationUserLocalService: DomainIAMAuthenticationUserLocalService,
    configProvider: ConfigProviderService,
    protected dataUserStepDataItemsService: DataCacheAuthUserStepDataItemsEntityService,
    domainUsersEntityService: DomainIAMUsersService,
    logger: LoggerService,
    @Inject(CoreConstants.DOMAIN_MODULE_NAME)
    moduleName: string,
    tokenManager: DomainIAMTokenManagerService
  ) {
    super(
      {
        [Constants.DOMAIN_IAM_AUTH_OAUTH2_SERVICE_NAME]:
          authenticationOAuth2Service,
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
      configProvider,
      logger,
      moduleName,
      dataUserStepDataItemsService,
      domainUsersEntityService,
      tokenManager
    );
  }
}
