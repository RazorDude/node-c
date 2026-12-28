import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheCourse } from '../../../cache/entities/courses/courses.entity.js';

@Injectable()
export class DataCacheClusterHashmapCoursesEntityService extends RedisEntityService<DataCacheCourse> {
  constructor(repository: RedisEntityRepositoryService<DataCacheCourse>) {
    super(repository);
  }
}
