import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheStandaloneUserEntitySchema } from './users.entity.js';
import { DataCacheStandaloneUsersEntityService } from './users.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_STANDALONE_MODULE_NAME,
      schema: DataCacheStandaloneUserEntitySchema
    })
  ],
  providers: [DataCacheStandaloneUsersEntityService],
  exports: [DataCacheStandaloneUsersEntityService]
})
export class DataCacheStandaloneUsersEntityModule {}
