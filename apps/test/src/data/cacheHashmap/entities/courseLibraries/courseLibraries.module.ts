import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  type DataCacheHashmapCourseLibrary,
  DataCacheHashmapCourseLibraryEntitySchema
} from './courseLibraries.entity.js';
import { DataCacheHashmapCourseLibrariesEntityService } from './courseLibraries.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCacheHashmapCourseLibrary>({
      dataModuleName: Constants.DATA_CACHE_HASHMAP_MODULE_NAME,
      schema: DataCacheHashmapCourseLibraryEntitySchema
    })
  ],
  providers: [DataCacheHashmapCourseLibrariesEntityService],
  exports: [DataCacheHashmapCourseLibrariesEntityService]
})
export class DataCacheHashmapCourseLibrariesEntityModule {}
