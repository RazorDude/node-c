import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheHashmapCourseLibrary } from './courseLibraries.entity.js';

@Injectable()
export class DataCacheHashmapCourseLibrariesEntityService extends RedisEntityService<DataCacheHashmapCourseLibrary> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheHashmapCourseLibrary>
  ) {
    super(repository);
  }
}
