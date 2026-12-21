import { type EntitySchema, EntitySchemaColumnType } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { type DataCacheHashmapCourseBookmark } from '../courseBookmarks/courseBookmarks.entity.js';

export interface DataCacheHashmapCourseLibrary {
  library?: {
    bookmarks?: DataCacheHashmapCourseBookmark[];
    lastOpenedCourseId?: number;
  };
  userId: number;
}

export const DataCacheHashmapCourseLibraryEntitySchema: EntitySchema = {
  columns: {
    library: {
      type: EntitySchemaColumnType.Object
    },
    userId: {
      primary: true,
      primaryOrder: 0,
      type: EntitySchemaColumnType.Integer
    }
  },
  name: 'courseLibrary',
  storeKey: Constants.DATA_CACHE_HASHMAP_COURSE_LIBRARIES_STORE_KEY
};
