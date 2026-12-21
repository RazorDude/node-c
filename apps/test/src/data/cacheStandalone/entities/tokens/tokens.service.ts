import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheStandaloneToken } from './tokens.entity.js';

@Injectable()
export class DataCacheStandaloneTokensEntityService extends RedisEntityService<DataCacheStandaloneToken> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheStandaloneToken>
  ) {
    super(repository);
  }
}
