import { EntitySchema } from 'typeorm';

import { DBEntitySchema } from '../../../dbBase/entity/base.db.entity.js';
import { DataDBCourse } from '../courses/courses.entity.js';

export interface DataDBCourseRating {
  course?: DataDBCourse;
  courseId: number;
  createdAt: Date;
  deletedAt?: Date;
  rating: number;
  updatedAt: Date;
  userId: number;
}

export const DataDBCourseRatingEntitySchema =
  new EntitySchema<DataDBCourseRating>({
    columns: {
      courseId: { primary: true, type: 'integer' },
      createdAt: DBEntitySchema.columns.createdAt,
      deletedAt: DBEntitySchema.columns.deletedAt,
      rating: { type: 'integer' },
      updatedAt: DBEntitySchema.columns.updatedAt,
      userId: { primary: true, type: 'integer' }
    },
    relations: {
      course: {
        type: 'many-to-one',
        target: 'course',
        joinColumn: { name: 'courseId', referencedColumnName: 'id' }
      }
    },
    tableName: 'courseRatings',
    name: 'courseRating'
  });
