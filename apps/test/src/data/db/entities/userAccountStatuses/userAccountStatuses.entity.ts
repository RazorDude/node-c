import { EntitySchema } from 'typeorm';

import {
  type DBEntity,
  DBEntitySchema
} from '../../../dbBase/entity/base.db.entity.js';

export interface DataDBUserAccountStatus<
  User extends DBEntity = DBEntity
> extends DBEntity {
  label: string;
  name: string;
  userLoginAllowed: boolean;
  users?: User[];
}

export const DataDBUserAccountStatusEntitySchema =
  new EntitySchema<DataDBUserAccountStatus>({
    columns: {
      ...DBEntitySchema.columns,
      label: { type: 'varchar', unique: true },
      name: { type: 'varchar', unique: true },
      userLoginAllowed: { type: 'boolean', default: true }
    },
    name: 'userAccountStatus',
    relations: {
      users: {
        type: 'one-to-many',
        target: 'user',
        inverseSide: 'accountStatus'
      }
    },
    tableName: 'userAccountStatuses'
  });
