import { type DynamicModule, Module } from '@nestjs/common';

import { RedisEntityModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheSentinel.entities.js';

@Module({})
export class DataCacheSentinelModule extends RedisEntityModule {
  static register(): DynamicModule {
    return RedisEntityModule.register({
      folderData: FolderData,
      moduleClass: DataCacheSentinelModule,
      moduleName: Constants.DATA_CACHE_SENTINEL_MODULE_NAME
    });
  }
}
