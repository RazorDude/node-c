import { Injectable } from '@nestjs/common';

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

@Injectable()
export class DomainIAMAuthenticationUserLocalService extends BaseIAMAuthenticationUserLocalService<
  DomainIAMAuthenticationUserLocalUserFields,
  DomainIAMAuthenticationUserLocalUserFields
> {
  constructor(
    mfaTOTPService: DomainIAMMFATOTPService,
    protected userLoginLogsService: DataAuditUserLoginLogsService
  ) {
    super(Constants.DOMAIN_IAM_AUTH_USER_LOCAL_SERVICE_NAME, {
      [IAMMFAType.TOTP]: mfaTOTPService
    });
  }

  async complete(
    data: DomainIAMAuthenticationUserLocalCompleteData,
    options: DomainIAMAuthenticationUserLocalCompleteOptions<DomainIAMAuthenticationUserLocalUserFields>
  ): Promise<DomainIAMAuthenticationUserLocalCompleteResult> {
    const { logger, userLoginLogsService } = this;
    const startTime = performance.now();
    const result = await super.complete(data, options);
    await userLoginLogsService.create({
      durationInSeconds:
        (performance.now() - startTime) / Constants.MILLISECONDS_IN_A_SECOND,
      mfaUsed: result.mfaUsed,
      requestId: logger.getRequestId(),
      userId: options.context.id
    });
    return result;
  }
}
