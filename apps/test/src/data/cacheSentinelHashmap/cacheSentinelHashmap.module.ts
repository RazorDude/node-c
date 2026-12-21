import { type DynamicModule, Module } from '@nestjs/common';

import { RedisEntityModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheSentinelHashmap.entities.js';

@Module({})
export class DataCacheSentinelHashmapModule extends RedisEntityModule {
  static register(): DynamicModule {
    return RedisEntityModule.register({
      folderData: FolderData,
      moduleClass: DataCacheSentinelHashmapModule,
      moduleName: Constants.DATA_CACHE_SENTINEL_HASHMAP_MODULE_NAME
    });
  }
}
