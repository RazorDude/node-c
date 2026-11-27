import { Inject, Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';
import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalUnreachableConsumerUserFields } from './authenticationUserLocalUnreachableConsumer.definitions.js';

@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalUnreachableConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalUnreachableConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalUnreachableConsumerUserFields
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
      Constants.DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_UNREACHABLE_SERVICE_NAME
    );
  }
}
