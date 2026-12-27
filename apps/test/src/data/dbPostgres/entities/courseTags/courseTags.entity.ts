import { GenericObject } from '@node-c/core';

import { EntitySchema } from 'typeorm';

import { type DBEntity } from '../../../dbBase/entity/base.db.entity.js';
import { DBPostgresEntitySchema } from '../../../dbPostgresBase/entity/base.dbPostgres.entity.js';

export interface DataDBPostgresCourseTag extends DBEntity {
  metadata: GenericObject;
  name: string;
}

export const DataDBPostgresCourseTagEntitySchema =
  new EntitySchema<DataDBPostgresCourseTag>({
    columns: {
      ...DBPostgresEntitySchema.columns,
      metadata: { type: 'jsonb' },
      name: { type: 'varchar', unique: true }
    },
    name: 'courseTag',
    tableName: 'courseTags'
  });
