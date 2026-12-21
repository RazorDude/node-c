import { Injectable } from '@nestjs/common';

import { type DataDeleteResult } from '@node-c/core';
import {
  CreateOptions,
  CreatePrivateOptions,
  DeleteOptions,
  DeletePrivateOptions,
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheHashmapCourse } from './courses.entity.js';

// a forced transaction, so that the e2e tests use the hashmap variant of the store's transactions
@Injectable()
export class DataCacheHashmapCoursesEntityService extends RedisEntityService<DataCacheHashmapCourse> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheHashmapCourse>
  ) {
    super(repository);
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
