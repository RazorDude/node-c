import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  type DataCacheClusterUserCourseProgress,
  DataCacheClusterUserCourseProgressEntitySchema
} from './userCourseProgress.entity.js';
import { DataCacheClusterUserCourseProgressEntityService } from './userCourseProgress.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCacheClusterUserCourseProgress>({
      dataModuleName: Constants.DATA_CACHE_CLUSTER_MODULE_NAME,
      schema: DataCacheClusterUserCourseProgressEntitySchema
    })
  ],
  providers: [DataCacheClusterUserCourseProgressEntityService],
  exports: [DataCacheClusterUserCourseProgressEntityService]
})
export class DataCacheClusterUserCourseProgressEntityModule {}
