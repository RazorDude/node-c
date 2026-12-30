import { Injectable } from '@nestjs/common';

import { IAMTokenManagerService as BaseIAMTokenManagerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataCacheStandaloneToken } from '../../../../data/cacheStandalone/entities/tokens/tokens.entity.js';
import { DomainCoursePlatformMembersAuthenticationUserLocalService } from '../authenticationUserLocal/authenticationUserLocal.service.js';
import { DomainCoursePlatformMembersTokensService } from '../tokens/tokens.service.js';

@Injectable()
export class DomainCoursePlatformMembersTokenManagerService extends BaseIAMTokenManagerService<DataCacheStandaloneToken> {
  constructor(
    protected authenticationUserLocalService: DomainCoursePlatformMembersAuthenticationUserLocalService,
    domainTokensEntityService: DomainCoursePlatformMembersTokensService
  ) {
    super(
      {
        [Constants.DOMAIN_COURSE_PLATFORM_MEMBERS_AUTH_USER_LOCAL_SERVICE_NAME]:
          authenticationUserLocalService
      },
      domainTokensEntityService
    );
  }
}
