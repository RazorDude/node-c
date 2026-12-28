import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheRedisStandaloneImportLockEntitySchema } from './importLocks.entity.js';
import { DataCacheRedisStandaloneImportLocksEntityService } from './importLocks.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_REDIS_STANDALONE_MODULE_NAME,
      schema: DataCacheRedisStandaloneImportLockEntitySchema
    })
  ],
  providers: [DataCacheRedisStandaloneImportLocksEntityService],
  exports: [DataCacheRedisStandaloneImportLocksEntityService]
})
export class DataCacheRedisStandaloneImportLocksEntityModule {}
