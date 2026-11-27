import { Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  type DataDeleteResult,
  LoggerService
} from '@node-c/core';
import {
  CreateOptions,
  CreatePrivateOptions,
  DeleteOptions,
  DeletePrivateOptions,
  RedisEntityService,
  RedisRepositoryService,
  RedisStoreService
} from '@node-c/data-redis';

import { DataCacheHashmapCourse } from './courses.entity.js';

// a forced transaction, so that the e2e tests use the hashmap variant of the store's transactions
@Injectable()
export class DataCacheHashmapCoursesEntityService extends RedisEntityService<DataCacheHashmapCourse> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCacheHashmapCourse>,
    store: RedisStoreService
  ) {
    super(configProvider, logger, repository, store);
  }

  create(
    data: Partial<DataCacheHashmapCourse>,
    options?: CreateOptions,
    privateOptions?: CreatePrivateOptions
  ): Promise<DataCacheHashmapCourse> {
    return super.create(
      data,
      { ...options, forceTransaction: true },
      privateOptions
    );
  }

  delete(
    options: DeleteOptions,
    privateOptions?: DeletePrivateOptions
  ): Promise<DataDeleteResult<DataCacheHashmapCourse>> {
    return super.delete({ ...options, forceTransaction: true }, privateOptions);
  }
}
