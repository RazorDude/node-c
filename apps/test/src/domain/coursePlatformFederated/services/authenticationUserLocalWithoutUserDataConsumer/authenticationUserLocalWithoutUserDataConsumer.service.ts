import { Injectable } from '@nestjs/common';

import { IAMAuthenticationUserLocalConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DomainCoursePlatformFederatedAuthenticationUserLocalWithoutUserDataConsumerUserFields } from './authenticationUserLocalWithoutUserDataConsumer.definitions.js';

@Injectable()
export class DomainCoursePlatformFederatedAuthenticationUserLocalWithoutUserDataConsumerService extends IAMAuthenticationUserLocalConsumerService<
  DomainCoursePlatformFederatedAuthenticationUserLocalWithoutUserDataConsumerUserFields,
  DomainCoursePlatformFederatedAuthenticationUserLocalWithoutUserDataConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_WITHOUT_USER_DATA_SERVICE_NAME
    );
  }
}
