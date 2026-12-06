import { Module } from '@nestjs/common';

import { RedisRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';
import {
  type DataCacheCourse,
  DataCacheCourseSchema
} from '../../../cache/entities/courses/courses.entity.js';

import { DataCacheSentinelReplicaCoursesEntityService } from './courses.service.js';

@Module({
  imports: [
    RedisRepositoryModule.register<DataCacheCourse>({
      dataModuleName: Constants.DATA_CACHE_SENTINEL_REPLICA_MODULE_NAME,
      schema: DataCacheCourseSchema
    })
  ],
  providers: [DataCacheSentinelReplicaCoursesEntityService],
  exports: [DataCacheSentinelReplicaCoursesEntityService]
})
export class DataCacheSentinelReplicaCoursesEntityModule {}
