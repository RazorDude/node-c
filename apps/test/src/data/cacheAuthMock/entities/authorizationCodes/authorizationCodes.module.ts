import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheAuthMockAuthorizationCodeEntitySchema } from './authorizationCodes.entity.js';
import { DataCacheAuthMockAuthorizationCodesEntityService } from './authorizationCodes.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_AUTH_MOCK_MODULE_NAME,
      schema: DataCacheAuthMockAuthorizationCodeEntitySchema
    })
  ],
  providers: [DataCacheAuthMockAuthorizationCodesEntityService],
  exports: [DataCacheAuthMockAuthorizationCodesEntityService]
})
export class DataCacheAuthMockAuthorizationCodesEntityModule {}
