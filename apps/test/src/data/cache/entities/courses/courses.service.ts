import { Injectable } from '@nestjs/common';

import { DataDeleteResult, DataUpdateResult } from '@node-c/core';
import {
  BulkCreateOptions,
  BulkCreatePrivateOptions,
  CreateOptions,
  CreatePrivateOptions,
  DeleteOptions,
  DeletePrivateOptions,
  RedisEntityRepositoryService,
  RedisEntityService,
  UpdateOptions,
  UpdatePrivateOptions
} from '@node-c/data-redis';

import { DataCacheCourse } from './courses.entity.js';

// forced transactions, so that the e2e tests use the transactional paths of the Redis entity and store services
@Injectable()
export class DataCacheCoursesEntityService extends RedisEntityService<DataCacheCourse> {
  constructor(repository: RedisEntityRepositoryService<DataCacheCourse>) {
    super(repository);
  }

  bulkCreate(
    data: Partial<DataCacheCourse>[],
    options?: BulkCreateOptions,
    privateOptions?: BulkCreatePrivateOptions
  ): Promise<DataCacheCourse[]> {
    return super.bulkCreate(
      data,
      { ...options, forceTransaction: true },
      privateOptions
    );
  }

  create(
    data: Partial<DataCacheCourse>,
    options?: CreateOptions,
    privateOptions?: CreatePrivateOptions
  ): Promise<DataCacheCourse> {
    return super.create(
      data,
      { ...options, forceTransaction: true },
      privateOptions
    );
  }

  delete(
    options: DeleteOptions,
    privateOptions?: DeletePrivateOptions
  ): Promise<DataDeleteResult<DataCacheCourse>> {
    return super.delete({ ...options, forceTransaction: true }, privateOptions);
  }

  update(
    data: DataCacheCourse,
    options: UpdateOptions,
    privateOptions?: UpdatePrivateOptions
  ): Promise<DataUpdateResult<DataCacheCourse>> {
    return super.update(
      data,
      { ...options, forceTransaction: true },
      privateOptions
    );
  }
}
