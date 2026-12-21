import { EntitySchema } from 'typeorm';

export interface DataAuthMockUser {
  email: string;
  id: number;
  name: string;
}

export const DataAuthMockUserEntitySchema = new EntitySchema<DataAuthMockUser>({
  columns: {
    email: { type: 'varchar', unique: true },
    id: { generated: 'increment', primary: true, type: 'integer' },
    name: { type: 'varchar' }
  },
  name: 'user',
  tableName: 'users'
});
