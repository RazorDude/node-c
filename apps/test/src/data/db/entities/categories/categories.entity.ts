import { EntitySchema } from 'typeorm';

import {
  type DBEntity,
  DBEntitySchema
} from '../../../dbBase/entity/base.db.entity.js';

export interface DataDBCategory<
  Course extends DBEntity = DBEntity
> extends DBEntity {
  courses?: Course[];
  name: string;
}

export const DataDBCategoryEntitySchema = new EntitySchema<
  DataDBCategory<DBEntity>
>({
  columns: {
    ...DBEntitySchema.columns,
    name: { type: 'varchar', unique: true }
  },
  name: 'category',
  relations: {
    courses: {
      type: 'one-to-many',
      target: 'course',
      inverseSide: 'category'
    }
  },
  tableName: 'category'
});
