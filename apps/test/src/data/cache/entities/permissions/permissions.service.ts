import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCachePermission } from './permissions.entity.js';

@Injectable()
export class DataCachePermissionsEntityService extends RedisEntityService<DataCachePermission> {
  constructor(repository: RedisEntityRepositoryService<DataCachePermission>) {
    super(repository);
  }
}
