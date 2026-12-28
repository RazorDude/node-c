import { Injectable } from '@nestjs/common';
import {
  DOMAIN_ENTITY_SERVICE_DEFAULT_METHODS,
  DomainBulkCreatePrivateOptions,
  DomainBulkCreateResult,
  DomainDataEntityServiceType,
  DomainEntityService,
  DomainUpdateOptions,
  DomainUpdatePrivateOptions,
  DomainUpdateResult,
  type GenericObject,
  setNested
} from '@node-c/core';

import { DataCacheStandaloneUser } from '../../../../data/cacheStandalone/entities/users/users.entity.js';
import { DataCacheStandaloneUsersEntityService } from '../../../../data/cacheStandalone/entities/users/users.service.js';
import { DataDBUsersDataEntityServiceData } from '../../../../data/db/entities/users/users.definitions.js';
import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';
import { DataDBUsersService } from '../../../../data/db/entities/users/users.service.js';
import { DomainCoursePlatformStandaloneImportLocksService } from '../importLocks/importLocks.service.js';

import {
  DomainCoursePlatformStandaloneUsersBulkCreateOptions,
  DomainCoursePlatformStandaloneUsersGetUserWithPermissionsDataOptions,
  DomainCoursePlatformStandaloneUsersGetUserWithPermissionsDataPrivateOptions,
  DomainCoursePlatformStandaloneUsersServiceData,
  DomainCoursePlatformStandaloneUsersServiceUpdateData
} from './users.definitions.js';

@Injectable()
export class DomainCoursePlatformStandaloneUsersService extends DomainEntityService<
  DataDBUser,
  DataDBUsersService,
  DomainCoursePlatformStandaloneUsersServiceData<DataDBUser>,
  { cache: DataCacheStandaloneUsersEntityService },
  DataDBUsersDataEntityServiceData<DataDBUser>
> {
  protected static readonly STUDENT_ROLE_ID = 2;

  constructor(
    protected dataCacheUsersService: DataCacheStandaloneUsersEntityService,
    dataEntityService: DataDBUsersService,
    protected importLocksService: DomainCoursePlatformStandaloneImportLocksService
  ) {
    super(dataEntityService, DOMAIN_ENTITY_SERVICE_DEFAULT_METHODS, {
      cache: dataCacheUsersService
    });
  }

  // a bulk create imports students, so the items are the rows of the imported file
  async bulkCreate(
    data: Partial<DataDBUser>[],
    options: DomainCoursePlatformStandaloneUsersBulkCreateOptions,
    privateOptions: DomainBulkCreatePrivateOptions
  ): Promise<DomainBulkCreateResult<DataDBUser>> {
    const { dataEntityService, importLocksService } = this;
    const { STUDENT_ROLE_ID } = DomainCoursePlatformStandaloneUsersService;
    const { columnMapping, ...otherOptions } = options;
    const { userId } = privateOptions;
    const entityName = dataEntityService.getEntityName();
    const { result: importLock } = await importLocksService.create({
      entityName,
      userId
    });
    try {
      const users: Partial<DataDBUser>[] = [];
      for (const item of data) {
        const row: GenericObject = item;
        const user: Partial<DataDBUser> = {};
        for (const columnHeader in columnMapping) {
          setNested(user, columnMapping[columnHeader], row[columnHeader]);
        }
        // these come last, so that no column of the file can change them
        setNested(user, 'accountStatusId', 1);
        setNested(user, 'assignedRoles', [{ id: STUDENT_ROLE_ID }]);
        users.push(user);
      }
      return await super.bulkCreate(users, otherOptions, privateOptions);
    } finally {
      await importLocksService.delete({
        filters: { entityName, id: importLock.id, userId }
      });
    }
  }

  async getUserWithPermissionsData(
    options: DomainCoursePlatformStandaloneUsersGetUserWithPermissionsDataOptions,
    privateOptions?: DomainCoursePlatformStandaloneUsersGetUserWithPermissionsDataPrivateOptions
  ): Promise<DataCacheStandaloneUser | null> {
    const { keepPassword } = privateOptions || {};
    const include = [...(options.include || []), 'accountStatus'];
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
    return {
      ...user,
      currentPermissions: {},
      password: keepPassword ? user.password : undefined
    };
  }

  async update(
    data: DomainCoursePlatformStandaloneUsersServiceUpdateData<DataDBUser>,
    options: DomainUpdateOptions,
    privateOptions?: DomainUpdatePrivateOptions
  ): Promise<DomainUpdateResult<DataDBUser>> {
    const updateResult = await super.update(data, options, privateOptions);
    const { id } = options.filters;
    if (typeof id !== 'undefined') {
      await this.dataCacheUsersService.delete({ filters: { id } });
    }
    return updateResult;
  }
}
