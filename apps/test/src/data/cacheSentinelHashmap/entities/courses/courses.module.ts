import { Module } from '@nestjs/common';

import { RedisRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';
import {
  type DataCacheCourse,
  DataCacheCourseSchema
} from '../../../cache/entities/courses/courses.entity.js';

import { DataCacheSentinelHashmapCoursesEntityService } from './courses.service.js';

@Module({
  imports: [
    RedisRepositoryModule.register<DataCacheCourse>({
      dataModuleName: Constants.DATA_CACHE_SENTINEL_HASHMAP_MODULE_NAME,
      schema: DataCacheCourseSchema
    })
  ],
  providers: [DataCacheSentinelHashmapCoursesEntityService],
  exports: [DataCacheSentinelHashmapCoursesEntityService]
})
export class DataCacheSentinelHashmapCoursesEntityModule {}
