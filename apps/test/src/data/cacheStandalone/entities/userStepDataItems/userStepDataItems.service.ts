import { Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import { RedisEntityService, RedisRepositoryService } from '@node-c/data-redis';

import { DataCacheStandaloneUserStepDataItem } from './userStepDataItems.entity.js';

@Injectable()
export class DataCacheStandaloneUserStepDataItemsEntityService extends RedisEntityService<DataCacheStandaloneUserStepDataItem> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCacheStandaloneUserStepDataItem>
  ) {
    super(configProvider, logger, repository);
  }
}
