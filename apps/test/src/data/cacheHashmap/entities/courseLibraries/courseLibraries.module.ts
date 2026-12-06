import { Module } from '@nestjs/common';

import { RedisRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  type DataCacheHashmapCourseLibrary,
  DataCacheHashmapCourseLibrarySchema
} from './courseLibraries.entity.js';
import { DataCacheHashmapCourseLibrariesEntityService } from './courseLibraries.service.js';

@Module({
  imports: [
    RedisRepositoryModule.register<DataCacheHashmapCourseLibrary>({
      dataModuleName: Constants.DATA_CACHE_HASHMAP_MODULE_NAME,
      schema: DataCacheHashmapCourseLibrarySchema
    })
  ],
  providers: [DataCacheHashmapCourseLibrariesEntityService],
  exports: [DataCacheHashmapCourseLibrariesEntityService]
})
export class DataCacheHashmapCourseLibrariesEntityModule {}
