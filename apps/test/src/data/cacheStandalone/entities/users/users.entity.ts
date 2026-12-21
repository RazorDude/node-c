import { type EntitySchema, EntitySchemaColumnType } from '@node-c/data-redis';
import { IAMUserWithPermissionsData } from '@node-c/domain-iam';

import {
  type RedisEntity,
  getDefaultEntitySchema
} from '../../../cacheBase/entity/base.redis.entity.js';
import { DataDBUser } from '../../../db/entities/users/users.entity.js';

const defaultSchema = getDefaultEntitySchema(
  EntitySchemaColumnType.Integer,
  'user'
);

export type DataCacheStandaloneUser = RedisEntity<number> &
  IAMUserWithPermissionsData<DataDBUser, number>;
export const DataCacheStandaloneUserEntitySchema: EntitySchema = {
  ...defaultSchema,
  columns: {
    ...defaultSchema.columns,
    accountStatus: {
      type: EntitySchemaColumnType.Object
    },
    accountStatusId: {
      type: EntitySchemaColumnType.Integer
    },
    assignedUserTypes: {
      type: EntitySchemaColumnType.Object
    },
    currentAuthorizationPoints: {
      type: EntitySchemaColumnType.Object
    },
    email: {
      type: EntitySchemaColumnType.String
    },
    firstName: {
      type: EntitySchemaColumnType.String
    },
    hasTakenIntro: {
      type: EntitySchemaColumnType.Boolean
    },
    isVerified: {
      type: EntitySchemaColumnType.Boolean
    },
    lastName: {
      type: EntitySchemaColumnType.String
    },
    mfaIsEnabled: {
      type: EntitySchemaColumnType.Boolean
    },
    mfaTOTPLastUsedStep: {
      type: EntitySchemaColumnType.Integer
    },
    mfaTOTPRecoveryCodes: {
      type: EntitySchemaColumnType.String
    },
    mfaTOTPSecret: {
      type: EntitySchemaColumnType.String
    },
    password: {
      type: EntitySchemaColumnType.String
    },
    phoneNumber: {
      type: EntitySchemaColumnType.String
    },
    profileImageKey: {
      type: EntitySchemaColumnType.String
    }
  }
};
