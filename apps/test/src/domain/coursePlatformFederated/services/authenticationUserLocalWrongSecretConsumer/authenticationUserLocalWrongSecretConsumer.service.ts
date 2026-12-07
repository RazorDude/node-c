import { Inject, Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';
import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerUserFields } from './authenticationUserLocalWrongSecretConsumer.definitions.js';

// exists only for the e2e test of a failed signature check of the provider's tokens, so it's configured with a wrong secret
@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalWrongSecretConsumerUserFields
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
      Constants.DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_WRONG_SECRET_SERVICE_NAME
    );
  }
}
