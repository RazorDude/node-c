import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheStandaloneUser } from './users.entity.js';

@Injectable()
export class DataCacheStandaloneUsersEntityService extends RedisEntityService<DataCacheStandaloneUser> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheStandaloneUser>
  ) {
    super(repository);
  }
}
