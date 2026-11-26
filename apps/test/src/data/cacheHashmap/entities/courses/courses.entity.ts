import { type EntitySchema, EntitySchemaColumnType } from '@node-c/data-redis';

import {
  type RedisEntity,
  getDefaultEntitySchema
} from '../../../cacheBase/entity/base.redis.entity.js';
import { DataDBCourse } from '../../../db/entities/db.entities.js';

const defaultSchema = getDefaultEntitySchema(
  EntitySchemaColumnType.Integer,
  'course'
);

export type DataCacheHashmapCourse = RedisEntity<number> & DataDBCourse;
export const DataCacheHashmapCourseSchema: EntitySchema = {
  ...defaultSchema,
  columns: {
    ...defaultSchema.columns,
    name: {
      type: EntitySchemaColumnType.String
    }
  }
};
