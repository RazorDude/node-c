import { EntitySchemaColumnOptions } from 'typeorm';

// Postgres has no datetime type, so the dates of the base columns are timestamptz
export const baseDBPostgresEntitySchema: {
  columns: { [columnName: string]: EntitySchemaColumnOptions };
} = {
  columns: {
    createdAt: {
      type: 'timestamptz',
      createDate: true
    },
    deletedAt: {
      type: 'timestamptz',
      deleteDate: true
    },
    id: {
      type: 'integer',
      primary: true,
      generated: true
    },
    updatedAt: {
      type: 'timestamptz',
      updateDate: true
    }
  }
};
