import { IAMPermission as BaseIAMPermission } from '@node-c/domain-iam';

import { EntitySchema } from 'typeorm';

import {
  type DBEntity,
  DBEntitySchema
} from '../../../dbBase/entity/base.db.entity.js';
import { DataDBCourse } from '../courses/courses.entity.js';
import { DataDBRole } from '../roles/roles.entity.js';
import { DataDBUserAccountStatus } from '../userAccountStatuses/userAccountStatuses.entity.js';

export interface DataDBUser extends DBEntity {
  accountStatus?: DataDBUserAccountStatus;
  accountStatusId: number;
  assignedCourses?: DataDBCourse[];
  assignedRoles?: DataDBRole[];
  currentPermissions?: { [permissionId: string]: BaseIAMPermission<number> };
  email: string;
  firstName: string;
  hasTakenIntro: boolean;
  isVerified: boolean;
  lastName: string;
  mfaIsEnabled: boolean;
  mfaTOTPLastUsedStep?: number | null;
  mfaTOTPRecoveryCodes?: string | null;
  mfaTOTPSecret?: string | null;
  password?: string;
  phoneNumber: string;
  profileImageKey?: string;
  profileImageUrl?: string;
}

export const DataDBUserEntitySchema = new EntitySchema<DataDBUser>({
  columns: {
    ...DBEntitySchema.columns,
    accountStatusId: { type: 'integer' },
    email: { type: 'varchar' },
    firstName: { type: 'varchar' },
    hasTakenIntro: { type: 'boolean', default: false },
    isVerified: { type: 'boolean', default: false },
    lastName: { type: 'varchar' },
    mfaIsEnabled: { type: 'boolean', default: false },
    mfaTOTPLastUsedStep: { type: 'integer', nullable: true, select: false },
    mfaTOTPRecoveryCodes: { type: 'text', nullable: true, select: false },
    mfaTOTPSecret: { type: 'varchar', nullable: true, select: false },
    password: { type: 'varchar', nullable: true, select: false },
    phoneNumber: { type: 'varchar', nullable: true },
    profileImageKey: { type: 'varchar', nullable: true }
  },
  indices: [
    {
      name: 'USERS_UNIQUE_IDX_0',
      unique: true,
      columns: ['email'],
      where: '"deletedAt" IS NULL'
    }
  ],
  name: 'user',
  relations: {
    accountStatus: {
      type: 'many-to-one',
      target: 'userAccountStatus',
      inverseSide: 'users'
    },
    assignedCourses: {
      type: 'many-to-many',
      target: 'course',
      inverseSide: 'users'
    },
    assignedRoles: {
      type: 'many-to-many',
      target: 'role',
      inverseSide: 'assignedUsers'
    }
  },
  tableName: 'users'
});
