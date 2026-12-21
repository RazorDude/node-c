import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheHashmapCourseBookmark } from './courseBookmarks.entity.js';

@Injectable()
export class DataCacheHashmapCourseBookmarksEntityService extends RedisEntityService<DataCacheHashmapCourseBookmark> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheHashmapCourseBookmark>
  ) {
    super(repository);
  }
}
