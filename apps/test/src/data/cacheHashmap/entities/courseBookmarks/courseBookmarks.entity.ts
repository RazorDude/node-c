import { type EntitySchema, EntitySchemaColumnType } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

export interface DataCacheHashmapCourseBookmark {
  courseId: number;
  label?: string;
  userId: number;
}

// the bookmarks are stored in the library of their user (the stored value of the courseLibrary schema)
export const DataCacheHashmapCourseBookmarkEntitySchema: EntitySchema = {
  columns: {
    courseId: {
      isInnerPrimary: true,
      type: EntitySchemaColumnType.Integer
    },
    label: {
      type: EntitySchemaColumnType.String
    },
    userId: {
      primary: true,
      primaryOrder: 0,
      type: EntitySchemaColumnType.Integer
    }
  },
  isArray: true,
  name: 'courseBookmark',
  nestedObjectContainerPath: 'library.bookmarks',
  storeKey: Constants.DATA_CACHE_HASHMAP_COURSE_LIBRARIES_STORE_KEY
};
