import { Injectable } from '@nestjs/common';

import { DomainEntityService } from '@node-c/core';

import { DataCacheClusterUserCourseProgress } from '../../../../data/cacheCluster/entities/userCourseProgress/userCourseProgress.entity.js';
import { DataCacheClusterUserCourseProgressEntityService } from '../../../../data/cacheCluster/entities/userCourseProgress/userCourseProgress.service.js';

@Injectable()
export class DomainCoursePlatformDelegatedUserCourseProgressService extends DomainEntityService<
  DataCacheClusterUserCourseProgress,
  DataCacheClusterUserCourseProgressEntityService
> {
  constructor(
    dataEntityService: DataCacheClusterUserCourseProgressEntityService
  ) {
    super(dataEntityService);
  }
}
