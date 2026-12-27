import { Injectable } from '@nestjs/common';

import { IAMAuthenticationPassthroughConsumerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { CoursePlatformStandaloneAuthenticationPassthroughConsumerUserFields } from './authenticationPassthroughConsumer.definitions.js';

/**
 * A service for integrating Passthrough authentication via other Node-C Apps as a consumer.
 * This service is intended for use by the consumer environment.
 */
@Injectable()
export class CoursePlatformStandaloneAuthenticationPassthroughConsumerService extends IAMAuthenticationPassthroughConsumerService<
  CoursePlatformStandaloneAuthenticationPassthroughConsumerUserFields,
  CoursePlatformStandaloneAuthenticationPassthroughConsumerUserFields
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_STANDALONE_AUTH_PASSTHROUGH_SERVICE_NAME
    );
  }
}
