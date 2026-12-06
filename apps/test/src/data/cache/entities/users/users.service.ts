import { Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import { RedisEntityService, RedisRepositoryService } from '@node-c/data-redis';

import { DataCacheUser } from './users.entity.js';

@Injectable()
export class DataCacheUsersEntityService extends RedisEntityService<DataCacheUser> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCacheUser>
  ) {
    super(configProvider, logger, repository);
  }
}
