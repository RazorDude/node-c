import { Injectable } from '@nestjs/common';

import {
  BulkCreateOptions,
  BulkCreatePrivateOptions,
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheClusterUserCourseProgress } from './userCourseProgress.entity.js';

// the userId hash tag keeps the items of a user in one hash slot, so that a transaction saves all of them or none
@Injectable()
export class DataCacheClusterUserCourseProgressEntityService extends RedisEntityService<DataCacheClusterUserCourseProgress> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheClusterUserCourseProgress>
  ) {
    super(repository);
  }

  bulkCreate(
    data: Partial<DataCacheClusterUserCourseProgress>[],
    options?: BulkCreateOptions,
    privateOptions?: BulkCreatePrivateOptions
  ): Promise<DataCacheClusterUserCourseProgress[]> {
    return super.bulkCreate(
      data,
      { ...options, forceTransaction: true },
      privateOptions
    );
  }
}
