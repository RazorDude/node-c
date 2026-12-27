import { Injectable } from '@nestjs/common';

import {
  IAMAuthenticationUserLocalService,
  IAMMFAType
} from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DomainCoursePlatformStandaloneMFATOTPService } from '../mfaTOTP/mfaTOTP.service.js';

import { DomainCoursePlatformStandaloneAuthenticationUserLocalUserFields } from './authenticationUserLocal.definitions.js';
/**
 * User & Password authentication as a standalone service. Its output can be used for the Passthrough service.
 */
@Injectable()
export class DomainCoursePlatformStandaloneAuthenticationUserLocalService extends IAMAuthenticationUserLocalService<
  DomainCoursePlatformStandaloneAuthenticationUserLocalUserFields,
  DomainCoursePlatformStandaloneAuthenticationUserLocalUserFields
> {
  constructor(mfaTOTPService: DomainCoursePlatformStandaloneMFATOTPService) {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_STANDALONE_AUTH_USER_LOCAL_SERVICE_NAME,
      {
        [IAMMFAType.TOTP]: mfaTOTPService
      }
    );
  }
}
