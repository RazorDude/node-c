import { Injectable } from '@nestjs/common';

import { IAMAuthenticationOktaService } from '@node-c/domain-iam-okta';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  DomainCoursePlatformStandaloneAuthenticationOktaGetUserDataFromExternalTokenPayloadsData,
  DomainCoursePlatformStandaloneAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult,
  DomainCoursePlatformStandaloneAuthenticationOktaUserFields
} from './authenticationOkta.definitions.js';

/**
 * Okta OIDC authentication as a standalone service. Its output can be used for the Passthrough service.
 */
@Injectable()
export class DomainCoursePlatformStandaloneAuthenticationOktaService extends IAMAuthenticationOktaService<
  DomainCoursePlatformStandaloneAuthenticationOktaUserFields,
  DomainCoursePlatformStandaloneAuthenticationOktaUserFields
> {
  protected static readonly INITIAL_PASSWORD_LENGTH = 30;

  constructor() {
    super(Constants.DOMAIN_COURSE_PLATFORM_STANDALONE_AUTH_OKTA_SERVICE_NAME);
  }

  async getUserDataFromExternalTokenPayloads(
    data: DomainCoursePlatformStandaloneAuthenticationOktaGetUserDataFromExternalTokenPayloadsData
  ): Promise<DomainCoursePlatformStandaloneAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult | null> {
    const parentResult = await super.getUserDataFromExternalTokenPayloads(data);
    if (!parentResult) {
      return null;
    }
    return {
      ...parentResult,
      accountStatusId: 1,
      assignedRoles: [{ id: 2 }],
      initialPassword: this.generateUrlEncodedString(
        DomainCoursePlatformStandaloneAuthenticationOktaService.INITIAL_PASSWORD_LENGTH
      ),
      phoneNumber: data.userData?.data?.user?.phone_number
    };
  }
}
