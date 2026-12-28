import {
  type EntitySchema,
  EntitySchemaColumnType,
  EntitySchemaColumnValidationType
} from '@node-c/data-redis';

import {
  type RedisEntity,
  getDefaultEntitySchema
} from '../../../cacheBase/entity/base.redis.entity.js';

import { DataCacheStandaloneProfileImageUploadStatus } from './profileImageUploads.definitions.js';

const defaultSchema = getDefaultEntitySchema(
  EntitySchemaColumnType.UUIDV7,
  'profileImageUpload'
);

export interface DataCacheStandaloneProfileImageUpload extends RedisEntity<string> {
  contentType: string;
  name: string;
  status: DataCacheStandaloneProfileImageUploadStatus;
  userId: number | string;
}

export const DataCacheStandaloneProfileImageUploadEntitySchema: EntitySchema = {
  ...defaultSchema,
  columns: {
    ...defaultSchema.columns,
    contentType: {
      type: EntitySchemaColumnType.String
    },
    name: {
      type: EntitySchemaColumnType.String
    },
    status: {
      type: EntitySchemaColumnType.String
    },
    userId: {
      type: EntitySchemaColumnType.Integer,
      validationProperties: [
        { type: EntitySchemaColumnValidationType.IsDefined }
      ]
    }
  }
};
