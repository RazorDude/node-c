import { Injectable } from '@nestjs/common';

import { IAMTokenManagerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataCacheAuthToken } from '../../../../data/cacheAuth/entities/tokens/tokens.entity.js';
import { DomainCoursePlatformFederatedAuthenticationOktaConsumerService } from '../authenticationOktaConsumer/authenticationOktaConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalConsumerService } from '../authenticationUserLocalConsumer/authenticationUserLocalConsumer.service.js';
import { DomainCoursePlatformFederatedAuthenticationUserLocalRenewalWithoutTokensConsumerService } from '../authenticationUserLocalRenewalWithoutTokensConsumer/authenticationUserLocalRenewalWithoutTokensConsumer.service.js';
import { DomainCoursePlatformFederatedTokensService } from '../tokens/tokens.service.js';

@Injectable()
export class DomainCoursePlatformFederatedTokenManagerService extends IAMTokenManagerService<DataCacheAuthToken> {
  constructor(
    protected authenticationOktaConsumerService: DomainCoursePlatformFederatedAuthenticationOktaConsumerService,
    protected authenticationUserLocalConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalConsumerService,
    protected authenticationUserLocalRenewalWithoutTokensConsumerService: DomainCoursePlatformFederatedAuthenticationUserLocalRenewalWithoutTokensConsumerService,
    domainTokensEntityService: DomainCoursePlatformFederatedTokensService
  ) {
    super(
      {
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_OKTA_SERVICE_NAME]:
          authenticationOktaConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_SERVICE_NAME]:
          authenticationUserLocalConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_USER_LOCAL_RENEWAL_WITHOUT_TOKENS_SERVICE_NAME]:
          authenticationUserLocalRenewalWithoutTokensConsumerService
      },
      domainTokensEntityService
    );
  }
}
