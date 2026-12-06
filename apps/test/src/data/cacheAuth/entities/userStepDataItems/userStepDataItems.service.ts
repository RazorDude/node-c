import { Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import { RedisEntityService, RedisRepositoryService } from '@node-c/data-redis';

import { DataCacheAuthUserStepDataItem } from './userStepDataItems.entity.js';

@Injectable()
export class DataCacheAuthUserStepDataItemsEntityService extends RedisEntityService<DataCacheAuthUserStepDataItem> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    repository: RedisRepositoryService<DataCacheAuthUserStepDataItem>
  ) {
    super(configProvider, logger, repository);
  }
}
