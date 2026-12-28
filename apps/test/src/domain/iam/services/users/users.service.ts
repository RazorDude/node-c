import { Injectable } from '@nestjs/common';

import {
  DOMAIN_ENTITY_SERVICE_DEFAULT_METHODS,
  DomainDataEntityServiceType,
  DomainUpdateOptions,
  DomainUpdatePrivateOptions,
  DomainUpdateResult
} from '@node-c/core';
import { type IAMPermission, IAMUsersService } from '@node-c/domain-iam';

import ld from 'lodash';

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
    dataEntityService: DataDBUsersService
  ) {
    super(dataEntityService, DOMAIN_ENTITY_SERVICE_DEFAULT_METHODS, {
      cache: cacheUsersEntityService
    });
  }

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
    return {
      ...user,
      currentPermissions,
      password: keepPassword ? user.password : undefined
    };
  }

  async update(
    data: DomainIAMUsersDomainEntityServiceUpdateData<DataDBUser>,
    options: DomainUpdateOptions,
    privateOptions?: DomainUpdatePrivateOptions
  ): Promise<DomainUpdateResult<DataDBUser>> {
    const { cacheUsersEntityService } = this;
    const updateResult = await super.update(data, options, privateOptions);
    const primaryKeys = cacheUsersEntityService.getPrimaryKeys();
    const cacheFilters = ld.pick(options.filters, primaryKeys);
    if (Object.keys(cacheFilters).length === primaryKeys.length) {
      await cacheUsersEntityService.delete({ filters: cacheFilters });
    }
    return updateResult;
  }
}
