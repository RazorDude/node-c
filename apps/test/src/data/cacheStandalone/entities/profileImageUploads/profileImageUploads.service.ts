import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheStandaloneProfileImageUpload } from './profileImageUploads.entity.js';

@Injectable()
export class DataCacheStandaloneProfileImageUploadsEntityService extends RedisEntityService<DataCacheStandaloneProfileImageUpload> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheStandaloneProfileImageUpload>
  ) {
    super(repository);
  }
}
