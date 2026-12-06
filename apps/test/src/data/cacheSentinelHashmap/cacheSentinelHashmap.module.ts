import { type DynamicModule, Module } from '@nestjs/common';

import { RedisModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheSentinelHashmap.entities.js';

@Module({})
export class DataCacheSentinelHashmapModule extends RedisModule {
  static register(): DynamicModule {
    return RedisModule.register({
      folderData: FolderData,
      moduleClass: DataCacheSentinelHashmapModule,
      moduleName: Constants.DATA_CACHE_SENTINEL_HASHMAP_MODULE_NAME
    });
  }
}
