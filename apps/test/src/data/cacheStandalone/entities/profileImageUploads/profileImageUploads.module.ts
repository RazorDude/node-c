import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheStandaloneProfileImageUploadEntitySchema } from './profileImageUploads.entity.js';
import { DataCacheStandaloneProfileImageUploadsEntityService } from './profileImageUploads.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register({
      dataModuleName: Constants.DATA_CACHE_STANDALONE_MODULE_NAME,
      schema: DataCacheStandaloneProfileImageUploadEntitySchema
    })
  ],
  providers: [DataCacheStandaloneProfileImageUploadsEntityService],
  exports: [DataCacheStandaloneProfileImageUploadsEntityService]
})
export class DataCacheStandaloneProfileImageUploadsEntityModule {}
