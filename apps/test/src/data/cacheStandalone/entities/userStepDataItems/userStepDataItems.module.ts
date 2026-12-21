import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheStandaloneUserStepDataItemEntitySchema } from './userStepDataItems.entity.js';
import { DataCacheStandaloneUserStepDataItemsEntityService } from './userStepDataItems.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_STANDALONE_MODULE_NAME,
      schema: DataCacheStandaloneUserStepDataItemEntitySchema
    })
  ],
  providers: [DataCacheStandaloneUserStepDataItemsEntityService],
  exports: [DataCacheStandaloneUserStepDataItemsEntityService]
})
export class DataCacheStandaloneUserStepDataItemsEntityModule {}
