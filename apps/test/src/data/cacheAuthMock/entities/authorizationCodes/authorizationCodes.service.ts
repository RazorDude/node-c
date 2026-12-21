import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheAuthMockAuthorizationCode } from './authorizationCodes.entity.js';

@Injectable()
export class DataCacheAuthMockAuthorizationCodesEntityService extends RedisEntityService<DataCacheAuthMockAuthorizationCode> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheAuthMockAuthorizationCode>
  ) {
    super(repository);
  }
}
