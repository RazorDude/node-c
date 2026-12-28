import { type EntitySchema, EntitySchemaColumnType } from '@node-c/data-redis';

import {
  type RedisEntity,
  getDefaultEntitySchema
} from '../../../cacheBase/entity/base.redis.entity.js';

const defaultSchema = getDefaultEntitySchema(
  EntitySchemaColumnType.UUIDV7,
  'importLock'
);

export interface DataCacheRedisStandaloneImportLock extends RedisEntity<string> {
  entityName: string;
  userId: number | string;
}

export const DataCacheRedisStandaloneImportLockEntitySchema: EntitySchema = {
  ...defaultSchema,
  columns: {
    ...defaultSchema.columns,
    entityName: {
      primary: true,
      primaryOrder: 0,
      type: EntitySchemaColumnType.String
    },
    // the entity and the user are the key, so that a second import of the same entity by the same user conflicts
    id: { ...defaultSchema.columns.id, primary: false },
    userId: {
      primary: true,
      primaryOrder: 1,
      type: EntitySchemaColumnType.Integer
    }
  }
};
