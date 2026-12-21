import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  type DataCacheCourse,
  DataCacheCourseEntitySchema
} from './courses.entity.js';
import { DataCacheCoursesEntityService } from './courses.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCacheCourse>({
      dataModuleName: Constants.DATA_CACHE_MODULE_NAME,
      schema: DataCacheCourseEntitySchema
    })
  ],
  providers: [DataCacheCoursesEntityService],
  exports: [DataCacheCoursesEntityService]
})
export class DataCacheCoursesEntityModule {}
