import { Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import { RedisEntityService, RedisRepositoryService } from '@node-c/data-redis';

import { DataCacheAuthToken } from './tokens.entity.js';

@Injectable()
export class DataCacheAuthTokensEntityService extends RedisEntityService<DataCacheAuthToken> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCacheAuthToken>
  ) {
    super(configProvider, logger, repository);
  }
}
