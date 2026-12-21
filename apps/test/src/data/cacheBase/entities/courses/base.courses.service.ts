import { Injectable } from '@nestjs/common';

import {
  BulkCreateOptions,
  BulkCreatePrivateOptions,
  CreateOptions,
  CreatePrivateOptions,
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheCourse } from '../../../cache/entities/courses/courses.entity.js';

// creates run in forced transactions and updates and deletes don't, so that the e2e tests cover both write paths
@Injectable()
export class BaseCacheCoursesEntityService extends RedisEntityService<DataCacheCourse> {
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
}
