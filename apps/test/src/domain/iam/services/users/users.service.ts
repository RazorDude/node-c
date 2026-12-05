import { Injectable } from '@nestjs/common';

import {
  DOMAIN_ENTITY_SERVICE_DEFAULT_METHODS,
  DomainDataEntityServiceType,
  DomainUpdateOptions,
  DomainUpdatePrivateOptions,
  DomainUpdateResult,
  LoggerService
} from '@node-c/core';
import { type IAMPermission, IAMUsersService } from '@node-c/domain-iam';

import { DataCacheUser } from '../../../../data/cache/entities/users/users.entity.js';
import { DataCacheUsersEntityService } from '../../../../data/cache/entities/users/users.service.js';
import { DataDBUsersDataEntityServiceData } from '../../../../data/db/entities/users/users.definitions.js';
import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';
import { DataDBUsersService } from '../../../../data/db/entities/users/users.service.js';

import {
  DomainIAMUsersDomainEntityServiceData,
  DomainIAMUsersDomainEntityServiceUpdateData,
  DomainIAMUsersGetUserWithPermissionsDataOptions,
  DomainIAMUsersGetUserWithPermissionsDataPrivateOptions
} from './users.definitions.js';

@Injectable()
export class DomainIAMUsersService extends IAMUsersService<
  DataDBUser,
  DataDBUsersService,
  DomainIAMUsersDomainEntityServiceData<DataDBUser>,
  { cache: DataCacheUsersEntityService },
  DataDBUsersDataEntityServiceData<DataDBUser>
> {
  constructor(
    protected cacheUsersEntityService: DataCacheUsersEntityService,
    dataEntityService: DataDBUsersService,
    logger: LoggerService
  ) {
    super(dataEntityService, DOMAIN_ENTITY_SERVICE_DEFAULT_METHODS, logger, {
      cache: cacheUsersEntityService
    });
  }

  // TODO: caching by email
  async getUserWithPermissionsData(
    options: DomainIAMUsersGetUserWithPermissionsDataOptions,
    privateOptions?: DomainIAMUsersGetUserWithPermissionsDataPrivateOptions
  ): Promise<DataCacheUser | null> {
    const { keepPassword } = privateOptions || {};
    const include = [
      ...(options.include || []),
      'accountStatus',
      'assignedCourses',
      'assignedRoles.permissions'
    ];
    const { result: user } = await this.findOne(
      {
        ...options,
        include,
        ...(options.filters.id
          ? {
              dataServices: ['cache', DomainDataEntityServiceType.Main],
              saveAdditionalResultsInFirstService: {
                serviceName: DomainDataEntityServiceType.Main,
                useResultsForFirstServiceReturnData: true
              }
            }
          : { dataServices: ['cache'] })
      },
      { withSecretFields: true }
    );
    if (!user) {
      return null;
    }
    const { assignedRoles } = user;
    const currentPermissions: { [id: string]: IAMPermission<number> } = {};
    if (assignedRoles) {
      assignedRoles.forEach((item, itemIndex) => {
        item.permissions?.forEach((pi) => {
          currentPermissions[pi.id] = pi;
        });
        user.assignedRoles![itemIndex].permissions = undefined;
      });
    }
    user.currentPermissions = currentPermissions;
    if (!keepPassword) {
      user.password = undefined;
    }
    return user as DataCacheUser;
  }

  async update(
    data: DomainIAMUsersDomainEntityServiceUpdateData<DataDBUser>,
    options: DomainUpdateOptions,
    privateOptions?: DomainUpdatePrivateOptions
  ): Promise<DomainUpdateResult<DataDBUser>> {
    const updateResult = await super.update(data, options, privateOptions);
    const { id } = options.filters;
    if (typeof id !== 'undefined') {
      await this.cacheUsersEntityService.delete({ filters: { id } });
    }
    return updateResult;
  }
}
