import { Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import {
  type DataCachePermission,
  DataCachePermissionEntitySchema
} from './permissions.entity.js';
import { DataCachePermissionsEntityService } from './permissions.service.js';

@Module({
  imports: [
    RedisEntityRepositoryModule.register<DataCachePermission>({
      dataModuleName: Constants.DATA_CACHE_MODULE_NAME,
      schema: DataCachePermissionEntitySchema
    })
  ],
  providers: [DataCachePermissionsEntityService],
  exports: [DataCachePermissionsEntityService]
})
export class DataCachePermissionsEntityModule {}
