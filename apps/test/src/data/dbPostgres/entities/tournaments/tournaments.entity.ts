import { GenericObject } from '@node-c/core';

import { EntitySchema } from 'typeorm';

import { type DBEntity } from '../../../dbBase/entity/base.db.entity.js';
import { baseDBPostgresEntitySchema } from '../base/base.dbPostgres.entity.js';

export interface DataDBPostgresTournament extends DBEntity {
  categories: string[];
  name: string;
  rules: GenericObject;
  startsAt: Date;
}

export const DataDBPostgresTournamentEntitySchema =
  new EntitySchema<DataDBPostgresTournament>({
    columns: {
      ...baseDBPostgresEntitySchema.columns,
      categories: { type: 'jsonb' },
      name: { type: 'varchar' },
      rules: { type: 'json' },
      startsAt: { type: 'timestamptz' }
    },
    name: 'tournament',
    tableName: 'tournaments'
  });
