import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheStandaloneTokenEntitySchema } from './tokens.entity.js';
import { DataCacheStandaloneTokensEntityService } from './tokens.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_STANDALONE_MODULE_NAME,
      schema: DataCacheStandaloneTokenEntitySchema
    })
  ],
  providers: [DataCacheStandaloneTokensEntityService],
  exports: [DataCacheStandaloneTokensEntityService]
})
export class DataCacheStandaloneTokensEntityModule {}
