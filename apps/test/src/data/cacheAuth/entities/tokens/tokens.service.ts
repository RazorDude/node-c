import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheAuthToken } from './tokens.entity.js';

@Injectable()
export class DataCacheAuthTokensEntityService extends RedisEntityService<DataCacheAuthToken> {
  constructor(repository: RedisEntityRepositoryService<DataCacheAuthToken>) {
    super(repository);
  }
}
