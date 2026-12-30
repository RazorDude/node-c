import { Injectable } from '@nestjs/common';

import { DomainMethod } from '@node-c/core';
import {
  type IAMPermission,
  type IAMUserWithPermissionsData,
  IAMUsersGetUserWithPermissionsDataOptions,
  IAMUsersGetUserWithPermissionsDataPrivateOptions,
  IAMUsersService
} from '@node-c/domain-iam';

import { DataDBMember } from '../../../../data/db/entities/members/members.entity.js';
import { DataDBMembersService } from '../../../../data/db/entities/members/members.service.js';

@Injectable()
export class DomainCoursePlatformMembersMembersService extends IAMUsersService<
  DataDBMember,
  DataDBMembersService
> {
  constructor(dataEntityService: DataDBMembersService) {
    super(dataEntityService, [DomainMethod.Find, DomainMethod.FindOne]);
  }

  async getUserWithPermissionsData(
    options: IAMUsersGetUserWithPermissionsDataOptions,
    privateOptions?: IAMUsersGetUserWithPermissionsDataPrivateOptions
  ): Promise<IAMUserWithPermissionsData<DataDBMember, number> | null> {
    const { result: member } = await this.findOne(
      { ...options, include: ['role.permissions'] },
      { withHiddenData: true }
    );
    if (!member) {
      return null;
    }
    const { role, ...memberData } = member;
    const currentPermissions: Record<string, IAMPermission<number>> = {};
    const permissions = role!.permissions!;
    for (const permission of permissions) {
      currentPermissions[permission.id] = permission;
    }
    return {
      ...memberData,
      currentPermissions,
      password: privateOptions?.keepPassword ? member.password : undefined
    };
  }
}
