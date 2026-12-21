import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheAuthUserStepDataItem } from './userStepDataItems.entity.js';

@Injectable()
export class DataCacheAuthUserStepDataItemsEntityService extends RedisEntityService<DataCacheAuthUserStepDataItem> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheAuthUserStepDataItem>
  ) {
    super(repository);
  }
}
