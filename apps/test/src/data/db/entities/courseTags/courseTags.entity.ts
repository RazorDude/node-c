import { EntitySchema } from 'typeorm';

import {
  type DBEntity,
  DBEntitySchema
} from '../../../dbBase/entity/base.db.entity.js';
import { DataDBCourse } from '../courses/courses.entity.js';

export interface DataDBCourseTag extends DBEntity {
  courses?: DataDBCourse[];
  name: string;
}

export const DataDBCourseTagEntitySchema = new EntitySchema<DataDBCourseTag>({
  columns: {
    ...DBEntitySchema.columns,
    name: { type: 'varchar', unique: true }
  },
  relations: {
    courses: {
      type: 'many-to-many',
      target: 'course',
      inverseSide: 'tags'
    }
  },
  tableName: 'courseTags',
  name: 'courseTag'
});
