import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheRedisStandaloneImportLock } from './importLocks.entity.js';

@Injectable()
export class DataCacheRedisStandaloneImportLocksEntityService extends RedisEntityService<DataCacheRedisStandaloneImportLock> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheRedisStandaloneImportLock>
  ) {
    super(repository);
  }
}
