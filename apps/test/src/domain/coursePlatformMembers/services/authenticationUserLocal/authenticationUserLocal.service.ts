import { Injectable } from '@nestjs/common';

import { IAMAuthenticationUserLocalService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataDBMember } from '../../../../data/db/entities/members/members.entity.js';

@Injectable()
export class DomainCoursePlatformMembersAuthenticationUserLocalService extends IAMAuthenticationUserLocalService<
  DataDBMember,
  DataDBMember
> {
  constructor() {
    super(
      Constants.DOMAIN_COURSE_PLATFORM_MEMBERS_AUTH_USER_LOCAL_SERVICE_NAME
    );
  }
}
