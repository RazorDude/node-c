import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  type DataCacheHashmapUserTournamentsProgress,
  DataCacheHashmapUserTournamentsProgressEntitySchema
} from './userTournamentsProgress.entity.js';
import { DataCacheHashmapUserTournamentsProgressEntityService } from './userTournamentsProgress.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCacheHashmapUserTournamentsProgress>(
      {
        dataModuleName: Constants.DATA_CACHE_HASHMAP_MODULE_NAME,
        schema: DataCacheHashmapUserTournamentsProgressEntitySchema
      }
    )
  ],
  providers: [DataCacheHashmapUserTournamentsProgressEntityService],
  exports: [DataCacheHashmapUserTournamentsProgressEntityService]
})
export class DataCacheHashmapUserTournamentsProgressEntityModule {}
