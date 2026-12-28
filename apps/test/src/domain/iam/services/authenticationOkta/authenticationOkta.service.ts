import { Injectable } from '@nestjs/common';

import { IAMAuthenticationOktaService } from '@node-c/domain-iam-okta';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  DomainIAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsData,
  DomainIAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult,
  DomainIAMAuthenticationOktaUserFields
} from './authenticationOkta.definitions.js';

@Injectable()
export class DomainIAMAuthenticationOktaService extends IAMAuthenticationOktaService<
  DomainIAMAuthenticationOktaUserFields,
  DomainIAMAuthenticationOktaUserFields
> {
  protected static readonly INITIAL_PASSWORD_LENGTH = 30;

  constructor() {
    super(Constants.DOMAIN_IAM_AUTH_OKTA_SERVICE_NAME);
  }

  async getUserDataFromExternalTokenPayloads(
    data: DomainIAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsData
  ): Promise<DomainIAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult | null> {
    const parentResult = await super.getUserDataFromExternalTokenPayloads(data);
    if (!parentResult) {
      return null;
    }
    return {
      ...parentResult,
      accountStatusId: 1,
      assignedRoles: [{ id: 2 }],
      initialPassword: this.generateUrlEncodedString(
        DomainIAMAuthenticationOktaService.INITIAL_PASSWORD_LENGTH
      ),
      phoneNumber: data.userData?.data?.user?.phone_number
    };
  }
}
