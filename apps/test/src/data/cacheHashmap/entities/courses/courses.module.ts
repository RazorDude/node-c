import { Module } from '@nestjs/common';

import { RedisRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  type DataCacheHashmapCourse,
  DataCacheHashmapCourseSchema
} from './courses.entity.js';
import { DataCacheHashmapCoursesEntityService } from './courses.service.js';

@Module({
  imports: [
    RedisRepositoryModule.register<DataCacheHashmapCourse>({
      dataModuleName: Constants.DATA_CACHE_HASHMAP_MODULE_NAME,
      schema: DataCacheHashmapCourseSchema
    })
  ],
  providers: [DataCacheHashmapCoursesEntityService],
  exports: [DataCacheHashmapCoursesEntityService]
})
export class DataCacheHashmapCoursesEntityModule {}
