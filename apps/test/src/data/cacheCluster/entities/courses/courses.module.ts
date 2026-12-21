import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';
import {
  type DataCacheCourse,
  DataCacheCourseEntitySchema
} from '../../../cache/entities/courses/courses.entity.js';

import { DataCacheClusterCoursesEntityService } from './courses.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCacheCourse>({
      dataModuleName: Constants.DATA_CACHE_CLUSTER_MODULE_NAME,
      schema: DataCacheCourseEntitySchema
    })
  ],
  providers: [DataCacheClusterCoursesEntityService],
  exports: [DataCacheClusterCoursesEntityService]
})
export class DataCacheClusterCoursesEntityModule {}
