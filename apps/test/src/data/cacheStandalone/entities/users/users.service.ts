import { Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import { RedisEntityService, RedisRepositoryService } from '@node-c/data-redis';

import { DataCacheStandaloneUser } from './users.entity.js';

@Injectable()
export class DataCacheStandaloneUsersEntityService extends RedisEntityService<DataCacheStandaloneUser> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCacheStandaloneUser>
  ) {
    super(configProvider, logger, repository);
  }
}
