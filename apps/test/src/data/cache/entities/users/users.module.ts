import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheUserEntitySchema } from './users.entity.js';
import { DataCacheUsersEntityService } from './users.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_MODULE_NAME,
      schema: DataCacheUserEntitySchema
    })
  ],
  providers: [DataCacheUsersEntityService],
  exports: [DataCacheUsersEntityService]
})
export class DataCacheUsersEntityModule {}
