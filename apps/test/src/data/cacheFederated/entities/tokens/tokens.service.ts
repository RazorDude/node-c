import { Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import { RedisEntityService, RedisRepositoryService } from '@node-c/data-redis';

import { DataCacheFederatedToken } from './tokens.entity.js';

@Injectable()
export class DataCacheFederatedTokensEntityService extends RedisEntityService<DataCacheFederatedToken> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCacheFederatedToken>
  ) {
    super(configProvider, logger, repository);
  }
}
