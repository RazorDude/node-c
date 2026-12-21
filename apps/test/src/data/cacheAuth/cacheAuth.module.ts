import { type DynamicModule, Module } from '@nestjs/common';

import { RedisEntityModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheAuth.entities.js';

@Module({})
export class DataCacheAuthModule extends RedisEntityModule {
  static register(): DynamicModule {
    return RedisEntityModule.register({
      folderData: FolderData,
      moduleClass: DataCacheAuthModule,
      moduleName: Constants.DATA_CACHE_AUTH_MODULE_NAME
    });
  }
}
