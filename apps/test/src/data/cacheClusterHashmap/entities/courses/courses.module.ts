import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';
import {
  type DataCacheCourse,
  DataCacheCourseEntitySchema
} from '../../../cache/entities/courses/courses.entity.js';

import { DataCacheClusterHashmapCoursesEntityService } from './courses.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCacheCourse>({
      dataModuleName: Constants.DATA_CACHE_CLUSTER_HASHMAP_MODULE_NAME,
      schema: DataCacheCourseEntitySchema
    })
  ],
  providers: [DataCacheClusterHashmapCoursesEntityService],
  exports: [DataCacheClusterHashmapCoursesEntityService]
})
export class DataCacheClusterHashmapCoursesEntityModule {}
