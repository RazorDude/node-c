import crypto from 'node:crypto';

import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ApplicationError,
  DomainCreateOptions,
  DomainCreatePrivateOptions,
  DomainCreateResult,
  DomainEntityService
} from '@node-c/core';

import { DataCacheRedisStandaloneImportLock } from '../../../../data/cacheRedisStandalone/entities/importLocks/importLocks.entity.js';
import { DataCacheRedisStandaloneImportLocksEntityService } from '../../../../data/cacheRedisStandalone/entities/importLocks/importLocks.service.js';

@Injectable()
export class DomainCoursePlatformStandaloneImportLocksService extends DomainEntityService<
  DataCacheRedisStandaloneImportLock,
  DataCacheRedisStandaloneImportLocksEntityService
> {
  protected static readonly MAX_RUNNING_IMPORTS = 2;

  constructor(
    dataEntityService: DataCacheRedisStandaloneImportLocksEntityService
  ) {
    super(dataEntityService);
  }

  // the create fails when the user already runs an import of the entity, and a lock above the limit is removed again
  async create(
    data: Partial<DataCacheRedisStandaloneImportLock>,
    options?: DomainCreateOptions,
    privateOptions?: DomainCreatePrivateOptions
  ): Promise<DomainCreateResult<DataCacheRedisStandaloneImportLock>> {
    const { dataEntityService } = this;
    const { MAX_RUNNING_IMPORTS } =
      DomainCoursePlatformStandaloneImportLocksService;
    const { entityName, userId } = data;
    const id = crypto.randomUUIDv7();
    const createResult = await super.create(
      { ...data, id },
      options,
      privateOptions
    );
    // the own lock is already counted, so simultaneous imports can't exceed the limit together
    const runningImportsCount = await dataEntityService.count({
      filters: { entityName }
    });
    if (runningImportsCount > MAX_RUNNING_IMPORTS) {
      await dataEntityService.delete({ filters: { entityName, id, userId } });
      throw new ApplicationError('Too many imports are running.', {
        errorCode: HttpStatus.TOO_MANY_REQUESTS
      });
    }
    return createResult;
  }
}
