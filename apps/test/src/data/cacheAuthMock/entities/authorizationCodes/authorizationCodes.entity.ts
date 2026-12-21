import { GenericObject } from '@node-c/core';
import { type EntitySchema, EntitySchemaColumnType } from '@node-c/data-redis';

import ld from 'lodash';

import { getDefaultEntitySchema } from '../../../cacheBase/entity/base.redis.entity.js';

export interface DataCacheAuthMockAuthorizationCode extends GenericObject<unknown> {
  code: string;
  codeChallenge?: string;
  email: string;
  name: string;
  nonce?: string;
  redirectUri: string;
  scope: string;
}

const baseSchema = getDefaultEntitySchema(
  EntitySchemaColumnType.String,
  'authorizationCode'
);
export const DataCacheAuthMockAuthorizationCodeEntitySchema: EntitySchema = {
  ...ld.omit(baseSchema, 'columns'),
  columns: {
    code: {
      generated: false,
      primary: true,
      primaryOrder: 0,
      type: EntitySchemaColumnType.String
    },
    codeChallenge: { type: EntitySchemaColumnType.String },
    email: { type: EntitySchemaColumnType.String },
    name: { type: EntitySchemaColumnType.String },
    nonce: { type: EntitySchemaColumnType.String },
    redirectUri: { type: EntitySchemaColumnType.String },
    scope: { type: EntitySchemaColumnType.String }
  }
};
