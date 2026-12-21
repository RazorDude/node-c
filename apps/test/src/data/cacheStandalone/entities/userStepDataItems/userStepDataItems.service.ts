import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheStandaloneUserStepDataItem } from './userStepDataItems.entity.js';

@Injectable()
export class DataCacheStandaloneUserStepDataItemsEntityService extends RedisEntityService<DataCacheStandaloneUserStepDataItem> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheStandaloneUserStepDataItem>
  ) {
    super(repository);
  }
}
