import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';
import {
  type DataCacheCourse,
  DataCacheCourseEntitySchema
} from '../../../cache/entities/courses/courses.entity.js';

import { DataCacheSentinelCoursesEntityService } from './courses.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCacheCourse>({
      dataModuleName: Constants.DATA_CACHE_SENTINEL_MODULE_NAME,
      schema: DataCacheCourseEntitySchema
    })
  ],
  providers: [DataCacheSentinelCoursesEntityService],
  exports: [DataCacheSentinelCoursesEntityService]
})
export class DataCacheSentinelCoursesEntityModule {}
