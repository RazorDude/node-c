import { EntitySchema } from 'typeorm';

import { DBEntitySchema } from '../../../dbBase/entity/base.db.entity.js';
import { DataDBRole } from '../roles/roles.entity.js';

export interface DataDBMember {
  createdAt: Date;
  deletedAt?: Date;
  email: string;
  firstName: string;
  lastName: string;
  password?: string;
  role?: DataDBRole;
  roleId: number;
  updatedAt: Date;
}

export const DataDBMemberEntitySchema = new EntitySchema<DataDBMember>({
  columns: {
    createdAt: DBEntitySchema.columns.createdAt,
    deletedAt: DBEntitySchema.columns.deletedAt,
    email: { primary: true, type: 'varchar' },
    firstName: { type: 'varchar' },
    lastName: { type: 'varchar' },
    password: { type: 'varchar', select: false },
    roleId: { type: 'integer' },
    updatedAt: DBEntitySchema.columns.updatedAt
  },
  relations: {
    role: {
      type: 'many-to-one',
      target: 'role',
      joinColumn: { name: 'roleId', referencedColumnName: 'id' }
    }
  },
  tableName: 'members',
  name: 'member'
});
