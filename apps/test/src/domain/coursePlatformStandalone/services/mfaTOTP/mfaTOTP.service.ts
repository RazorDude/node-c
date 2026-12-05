import { Inject, Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';
import { IAMMFATOTPService } from '@node-c/domain-iam';

import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';

@Injectable()
export class DomainCoursePlatformStandaloneMFATOTPService extends IAMMFATOTPService<DataDBUser> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    @Inject(CoreConstants.DOMAIN_MODULE_NAME)
    moduleName: string
  ) {
    super(configProvider, logger, moduleName);
  }
}
