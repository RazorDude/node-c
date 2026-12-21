import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheAuthMockTOTPEnrollmentEntitySchema } from './totpEnrollments.entity.js';
import { DataCacheAuthMockTOTPEnrollmentsEntityService } from './totpEnrollments.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_AUTH_MOCK_MODULE_NAME,
      schema: DataCacheAuthMockTOTPEnrollmentEntitySchema
    })
  ],
  providers: [DataCacheAuthMockTOTPEnrollmentsEntityService],
  exports: [DataCacheAuthMockTOTPEnrollmentsEntityService]
})
export class DataCacheAuthMockTOTPEnrollmentsEntityModule {}
