import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheAuthTokenEntitySchema } from './tokens.entity.js';
import { DataCacheAuthTokensEntityService } from './tokens.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_AUTH_MODULE_NAME,
      schema: DataCacheAuthTokenEntitySchema
    })
  ],
  providers: [DataCacheAuthTokensEntityService],
  exports: [DataCacheAuthTokensEntityService]
})
export class DataCacheAuthTokensEntityModule {}
