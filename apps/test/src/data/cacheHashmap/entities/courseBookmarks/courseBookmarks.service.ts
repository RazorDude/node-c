import { Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import { RedisEntityService, RedisRepositoryService } from '@node-c/data-redis';

import { DataCacheHashmapCourseBookmark } from './courseBookmarks.entity.js';

@Injectable()
export class DataCacheHashmapCourseBookmarksEntityService extends RedisEntityService<DataCacheHashmapCourseBookmark> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCacheHashmapCourseBookmark>
  ) {
    super(configProvider, logger, repository);
  }
}
