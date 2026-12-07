import { Inject, Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';
import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerUserFields } from './authenticationUserLocalWrongIdSecretConsumer.definitions.js';

// exists only for the e2e test of a failed signature check of the provider's id token, so it's configured with a wrong id secret
@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalWrongIdSecretConsumerUserFields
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
      Constants.DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_WRONG_ID_SECRET_SERVICE_NAME
    );
  }
}
