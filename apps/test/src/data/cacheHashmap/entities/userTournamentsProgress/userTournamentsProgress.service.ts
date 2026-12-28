import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheHashmapUserTournamentsProgress } from './userTournamentsProgress.entity.js';

@Injectable()
export class DataCacheHashmapUserTournamentsProgressEntityService extends RedisEntityService<DataCacheHashmapUserTournamentsProgress> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheHashmapUserTournamentsProgress>
  ) {
    super(repository);
  }
}
