import { EntitySchema } from 'typeorm';

import {
  type DBEntity,
  DBEntitySchema
} from '../../../dbBase/entity/base.db.entity.js';
import { DataDBCategory } from '../categories/categories.entity.js';
import { DataDBCourseType } from '../courseTypes/courseTypes.entity.js';

export interface DataDBCourse<
  Lesson extends DBEntity = DBEntity,
  Tag extends DBEntity = DBEntity,
  User extends DBEntity = DBEntity
> extends DBEntity {
  category?: DataDBCategory;
  categoryId?: number;
  courseType?: DataDBCourseType;
  courseTypeId: number;
  lessons?: Partial<Lesson>[];
  name: string;
  tags?: Partial<Tag>[];
  users?: User[];
}

export const DataDBCourseEntitySchema = new EntitySchema<DataDBCourse>({
  columns: {
    ...DBEntitySchema.columns,
    categoryId: { name: 'category_id', nullable: true, type: 'integer' },
    courseTypeId: { type: 'integer' },
    name: { type: 'varchar' }
  },
  indices: [
    {
      name: 'COURSES_UNIQUE_IDX_0',
      unique: true,
      columns: ['courseTypeId', 'name'],
      where: '"deletedAt" IS NULL'
    }
  ],
  relations: {
    category: {
      type: 'many-to-one',
      target: 'category',
      inverseSide: 'courses',
      joinColumn: { name: 'category_id', referencedColumnName: 'id' }
    },
    courseType: {
      type: 'many-to-one',
      target: 'courseType',
      inverseSide: 'courses'
    },
    lessons: {
      type: 'many-to-many',
      target: 'lesson',
      inverseSide: 'courses',
      joinTable: {
        name: 'courseLessons',
        joinColumn: { name: 'courseId', referencedColumnName: 'id' },
        inverseJoinColumn: { name: 'lessonId', referencedColumnName: 'id' }
      }
    },
    tags: {
      type: 'many-to-many',
      target: 'courseTag',
      inverseSide: 'courses',
      joinTable: {
        name: 'courseTagAssignments',
        joinColumn: { name: 'courseId', referencedColumnName: 'id' },
        inverseJoinColumn: { name: 'tagId', referencedColumnName: 'id' }
      }
    },
    users: {
      type: 'many-to-many',
      target: 'user',
      inverseSide: 'assignedCourses',
      joinTable: {
        name: 'userAssignedCourses',
        joinColumn: { name: 'courseId', referencedColumnName: 'id' },
        inverseJoinColumn: { name: 'userId', referencedColumnName: 'id' }
      }
    }
  },
  tableName: 'courses',
  name: 'course'
});
