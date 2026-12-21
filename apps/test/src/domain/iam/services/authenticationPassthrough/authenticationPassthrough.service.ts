import { Injectable } from '@nestjs/common';

import { IAMAuthenticationPassthroughService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainIAMAuthenticationPassthroughUserFields } from './authenticationPassthrough.definitions.js';

@Injectable()
export class DomainIAMAuthenticationPassthroughService extends IAMAuthenticationPassthroughService<
  DomainIAMAuthenticationPassthroughUserFields,
  DomainIAMAuthenticationPassthroughUserFields
> {
  constructor() {
    super(Constants.DOMAIN_IAM_AUTH_PASSTHROUGH_SERVICE_NAME);
  }
}
