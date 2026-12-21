import {
  type EntitySchema,
  EntitySchemaColumnType,
  EntitySchemaColumnValidationType
} from '@node-c/data-redis';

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
export const DataCacheHashmapCourseEntitySchema: EntitySchema = {
  ...defaultSchema,
  columns: {
    ...defaultSchema.columns,
    courseType: {
      type: EntitySchemaColumnType.Object,
      validationProperties: [
        { type: EntitySchemaColumnValidationType.NestedValidation }
      ]
    },
    courseTypeId: {
      type: EntitySchemaColumnType.Integer
    },
    name: {
      type: EntitySchemaColumnType.String,
      validationProperties: [
        {
          message: 'The name of the course is required.',
          type: EntitySchemaColumnValidationType.IsDefined
        }
      ]
    }
  }
};
