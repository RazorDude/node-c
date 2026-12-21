import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheAuthUserStepDataItemEntitySchema } from './userStepDataItems.entity.js';
import { DataCacheAuthUserStepDataItemsEntityService } from './userStepDataItems.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_AUTH_MODULE_NAME,
      schema: DataCacheAuthUserStepDataItemEntitySchema
    })
  ],
  providers: [DataCacheAuthUserStepDataItemsEntityService],
  exports: [DataCacheAuthUserStepDataItemsEntityService]
})
export class DataCacheAuthUserStepDataItemsEntityModule {}
