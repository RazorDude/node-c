import { Module } from '@nestjs/common';

import { RedisRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  type DataCacheHashmapCourseBookmark,
  DataCacheHashmapCourseBookmarkSchema
} from './courseBookmarks.entity.js';
import { DataCacheHashmapCourseBookmarksEntityService } from './courseBookmarks.service.js';

@Module({
  imports: [
    RedisRepositoryModule.register<DataCacheHashmapCourseBookmark>({
      dataModuleName: Constants.DATA_CACHE_HASHMAP_MODULE_NAME,
      schema: DataCacheHashmapCourseBookmarkSchema
    })
  ],
  providers: [DataCacheHashmapCourseBookmarksEntityService],
  exports: [DataCacheHashmapCourseBookmarksEntityService]
})
export class DataCacheHashmapCourseBookmarksEntityModule {}
