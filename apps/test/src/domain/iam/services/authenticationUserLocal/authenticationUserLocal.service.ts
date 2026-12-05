import { Inject, Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';
import {
  IAMAuthenticationUserLocalService as BaseIAMAuthenticationUserLocalService,
  IAMMFAType
} from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataAuditUserLoginLogsService } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.service.js';
import { DomainIAMMFATOTPService } from '../mfaTOTP/mfaTOTP.service.js';

import {
  DomainIAMAuthenticationUserLocalCompleteData,
  DomainIAMAuthenticationUserLocalCompleteOptions,
  DomainIAMAuthenticationUserLocalCompleteResult,
  DomainIAMAuthenticationUserLocalUserFields
} from './authenticationUserLocal.definitions.js';

const timestampFixRegex = new RegExp(/\.\d+Z$/);

@Injectable()
export class DomainIAMAuthenticationUserLocalService extends BaseIAMAuthenticationUserLocalService<
  DomainIAMAuthenticationUserLocalUserFields,
  DomainIAMAuthenticationUserLocalUserFields
> {
  // oxlint-disable-next-line eslint/max-params -- DI in constructor.
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    mfaTOTPService: DomainIAMMFATOTPService,
    @Inject(CoreConstants.DOMAIN_MODULE_NAME)
    moduleName: string,
    protected userLoginLogsService: DataAuditUserLoginLogsService
  ) {
    super(
      configProvider,
      logger,
      moduleName,
      Constants.DOMAIN_IAM_AUTH_USER_LOCAL_SERVICE_NAME,
      { [IAMMFAType.TOTP]: mfaTOTPService }
    );
  }

  async complete(
    data: DomainIAMAuthenticationUserLocalCompleteData,
    options: DomainIAMAuthenticationUserLocalCompleteOptions<DomainIAMAuthenticationUserLocalUserFields>
  ): Promise<DomainIAMAuthenticationUserLocalCompleteResult> {
    const result = await super.complete(data, options);
    await this.userLoginLogsService.create({
      datetime: new Date()
        .toISOString()
        .replace('T', ' ')
        .replace(timestampFixRegex, ''),
      userId: options.context.id
    });
    return result;
  }
}
