import { Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import { RedisEntityService, RedisRepositoryService } from '@node-c/data-redis';

import { DataCacheStandaloneToken } from './tokens.entity.js';

@Injectable()
export class DataCacheStandaloneTokensEntityService extends RedisEntityService<DataCacheStandaloneToken> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCacheStandaloneToken>
  ) {
    super(configProvider, logger, repository);
  }
}
