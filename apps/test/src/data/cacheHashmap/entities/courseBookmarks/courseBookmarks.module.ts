import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  type DataCacheHashmapCourseBookmark,
  DataCacheHashmapCourseBookmarkEntitySchema
} from './courseBookmarks.entity.js';
import { DataCacheHashmapCourseBookmarksEntityService } from './courseBookmarks.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCacheHashmapCourseBookmark>({
      dataModuleName: Constants.DATA_CACHE_HASHMAP_MODULE_NAME,
      schema: DataCacheHashmapCourseBookmarkEntitySchema
    })
  ],
  providers: [DataCacheHashmapCourseBookmarksEntityService],
  exports: [DataCacheHashmapCourseBookmarksEntityService]
})
export class DataCacheHashmapCourseBookmarksEntityModule {}
