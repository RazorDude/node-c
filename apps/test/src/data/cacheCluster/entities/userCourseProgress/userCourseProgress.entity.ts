import { type EntitySchema, EntitySchemaColumnType } from '@node-c/data-redis';

export interface DataCacheClusterUserCourseProgress {
  courseId: number;
  createdAt: Date;
  progress: number;
  updatedAt: Date;
  userId: number;
}

export const DataCacheClusterUserCourseProgressEntitySchema: EntitySchema = {
  columns: {
    courseId: {
      primary: true,
      primaryOrder: 1,
      type: EntitySchemaColumnType.Integer
    },
    createdAt: {
      createDate: true,
      type: EntitySchemaColumnType.TimestampTz
    },
    progress: {
      type: EntitySchemaColumnType.Integer
    },
    updatedAt: {
      updateDate: true,
      type: EntitySchemaColumnType.TimestampTz
    },
    userId: {
      isHashTag: true,
      primary: true,
      primaryOrder: 0,
      type: EntitySchemaColumnType.Integer
    }
  },
  name: 'userCourseProgress',
  storeKey: 'userCourseProgress'
};
