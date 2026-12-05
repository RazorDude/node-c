import { Inject, Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';
import {
  IAMAuthenticationUserLocalService,
  IAMMFAType
} from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataAuditUserLoginLogsService } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.service.js';
import { DomainCoursePlatformStandaloneMFATOTPService } from '../mfaTOTP/mfaTOTP.service.js';

import {
  DomainCoursePlatformStandaloneAuthenticationUserLocalCompleteData,
  DomainCoursePlatformStandaloneAuthenticationUserLocalCompleteOptions,
  DomainCoursePlatformStandaloneAuthenticationUserLocalCompleteResult,
  DomainCoursePlatformStandaloneAuthenticationUserLocalUserFields
} from './authenticationUserLocal.definitions.js';
/**
 * User & Password authentication as a standalone service. Its output can be used for the Passthrough service.
 */
@Injectable()
export class DomainCoursePlatformStandaloneAuthenticationUserLocalService extends IAMAuthenticationUserLocalService<
  DomainCoursePlatformStandaloneAuthenticationUserLocalUserFields,
  DomainCoursePlatformStandaloneAuthenticationUserLocalUserFields
> {
  // oxlint-disable-next-line eslint/max-params -- DI in constructor.
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    mfaTOTPService: DomainCoursePlatformStandaloneMFATOTPService,
    @Inject(CoreConstants.DOMAIN_MODULE_NAME)
    moduleName: string,
    protected userLoginLogsService: DataAuditUserLoginLogsService
  ) {
    super(
      configProvider,
      logger,
      moduleName,
      Constants.DOMAIN_COURSE_PLATFORM_AUTH_USER_LOCAL_SERVICE_NAME,
      { [IAMMFAType.TOTP]: mfaTOTPService }
    );
  }

  async complete(
    data: DomainCoursePlatformStandaloneAuthenticationUserLocalCompleteData,
    options: DomainCoursePlatformStandaloneAuthenticationUserLocalCompleteOptions<DomainCoursePlatformStandaloneAuthenticationUserLocalUserFields>
  ): Promise<DomainCoursePlatformStandaloneAuthenticationUserLocalCompleteResult> {
    const result = await super.complete(data, options);
    // await this.userLoginLogsService.create({
    //   datetime: new Date()
    //     .toISOString()
    //     .replace('T', ' ')
    //     .replace(/\.\d+Z$/, ''),
    //   userId: options.context.id
    // });
    return result;
  }
}
