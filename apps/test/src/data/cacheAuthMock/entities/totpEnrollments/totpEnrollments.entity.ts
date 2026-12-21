import {
  AppConfigDomainIAMMFATOTPAlgorithm,
  GenericObject
} from '@node-c/core';
import { type EntitySchema, EntitySchemaColumnType } from '@node-c/data-redis';

import ld from 'lodash';

import { getDefaultEntitySchema } from '../../../cacheBase/entity/base.redis.entity.js';

export interface DataCacheAuthMockTOTPEnrollment extends GenericObject<unknown> {
  accountName: string;
  algorithm: AppConfigDomainIAMMFATOTPAlgorithm;
  digits: number;
  periodInSeconds: number;
  secret: string;
}

const baseSchema = getDefaultEntitySchema(
  EntitySchemaColumnType.String,
  'totpEnrollment'
);
export const DataCacheAuthMockTOTPEnrollmentEntitySchema: EntitySchema = {
  ...ld.omit(baseSchema, 'columns'),
  columns: {
    accountName: {
      generated: false,
      primary: true,
      primaryOrder: 0,
      type: EntitySchemaColumnType.String
    },
    algorithm: { type: EntitySchemaColumnType.String },
    digits: { type: EntitySchemaColumnType.Integer },
    periodInSeconds: { type: EntitySchemaColumnType.Integer },
    secret: { type: EntitySchemaColumnType.String }
  }
};
