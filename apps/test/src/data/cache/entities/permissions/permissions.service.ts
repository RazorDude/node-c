import { Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import { RedisEntityService, RedisRepositoryService } from '@node-c/data-redis';

import { DataCachePermission } from './permissions.entity.js';

@Injectable()
export class DataCachePermissionsEntityService extends RedisEntityService<DataCachePermission> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCachePermission>
  ) {
    super(configProvider, logger, repository);
  }
}
