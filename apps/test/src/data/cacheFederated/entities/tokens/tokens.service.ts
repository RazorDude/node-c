import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheFederatedToken } from './tokens.entity.js';

@Injectable()
export class DataCacheFederatedTokensEntityService extends RedisEntityService<DataCacheFederatedToken> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheFederatedToken>
  ) {
    super(repository);
  }
}
