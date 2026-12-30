import { type EntitySchema, EntitySchemaColumnType } from '@node-c/data-redis';

export interface RedisEntity<Id> {
  createdAt: Date;
  id: Id;
  updatedAt: Date;
}

export const getDefaultEntitySchema = (
  idColumn: EntitySchemaColumnType,
  name: string,
  storeKey?: string
): EntitySchema => {
  return {
    columns: {
      createdAt: {
        createDate: true,
        type: EntitySchemaColumnType.TimestampTz
      },
      id: {
        generated: true,
        primary: true,
        primaryOrder: 0,
        type: idColumn
      },
      updatedAt: {
        updateDate: true,
        type: EntitySchemaColumnType.TimestampTz
      }
    },
    name,
    storeKey: storeKey || name
  };
};
