import { Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import { RedisEntityService, RedisRepositoryService } from '@node-c/data-redis';

import { DataCacheHashmapCourseLibrary } from './courseLibraries.entity.js';

@Injectable()
export class DataCacheHashmapCourseLibrariesEntityService extends RedisEntityService<DataCacheHashmapCourseLibrary> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCacheHashmapCourseLibrary>
  ) {
    super(configProvider, logger, repository);
  }
}
