import { Injectable } from '@nestjs/common';

import { IAMAuthenticationManagerService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataCacheAuthUserStepDataItemsEntityService } from '../../../../data/cacheAuth/entities/userStepDataItems/userStepDataItems.service.js';
import { DataDBMember } from '../../../../data/db/entities/members/members.entity.js';

import { DomainCoursePlatformMembersAuthenticationUserLocalService } from '../authenticationUserLocal/authenticationUserLocal.service.js';
import { DomainCoursePlatformMembersMembersService } from '../members/members.service.js';
import { DomainCoursePlatformMembersTokenManagerService } from '../tokenManager/tokenManager.service.js';

@Injectable()
export class DomainCoursePlatformMembersAuthenticationManagerService extends IAMAuthenticationManagerService<DataDBMember> {
  constructor(
    protected authenticationUserLocalService: DomainCoursePlatformMembersAuthenticationUserLocalService,
    protected dataUserStepDataItemsService: DataCacheAuthUserStepDataItemsEntityService,
    domainUsersEntityService: DomainCoursePlatformMembersMembersService,
    tokenManager: DomainCoursePlatformMembersTokenManagerService
  ) {
    super(
      {
        [Constants.DOMAIN_COURSE_PLATFORM_MEMBERS_AUTH_USER_LOCAL_SERVICE_NAME]:
          authenticationUserLocalService
      },
      dataUserStepDataItemsService,
      domainUsersEntityService,
      tokenManager
    );
  }
}
