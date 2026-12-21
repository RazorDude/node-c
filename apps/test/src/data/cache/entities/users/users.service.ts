import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheUser } from './users.entity.js';

@Injectable()
export class DataCacheUsersEntityService extends RedisEntityService<DataCacheUser> {
  constructor(repository: RedisEntityRepositoryService<DataCacheUser>) {
    super(repository);
  }
}
