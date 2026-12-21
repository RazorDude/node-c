import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheFederatedTokenEntitySchema } from './tokens.entity.js';
import { DataCacheFederatedTokensEntityService } from './tokens.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_FEDERATED_MODULE_NAME,
      schema: DataCacheFederatedTokenEntitySchema
    })
  ],
  providers: [DataCacheFederatedTokensEntityService],
  exports: [DataCacheFederatedTokensEntityService]
})
export class DataCacheFederatedTokensEntityModule {}
