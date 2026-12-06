import { type DynamicModule, Module } from '@nestjs/common';

import { RedisModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheSentinel.entities.js';

@Module({})
export class DataCacheSentinelModule extends RedisModule {
  static register(): DynamicModule {
    return RedisModule.register({
      folderData: FolderData,
      moduleClass: DataCacheSentinelModule,
      moduleName: Constants.DATA_CACHE_SENTINEL_MODULE_NAME
    });
  }
}
