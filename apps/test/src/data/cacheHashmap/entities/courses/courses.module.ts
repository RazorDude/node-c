import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  type DataCacheHashmapCourse,
  DataCacheHashmapCourseEntitySchema
} from './courses.entity.js';
import { DataCacheHashmapCoursesEntityService } from './courses.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCacheHashmapCourse>({
      dataModuleName: Constants.DATA_CACHE_HASHMAP_MODULE_NAME,
      schema: DataCacheHashmapCourseEntitySchema
    })
  ],
  providers: [DataCacheHashmapCoursesEntityService],
  exports: [DataCacheHashmapCoursesEntityService]
})
export class DataCacheHashmapCoursesEntityModule {}
