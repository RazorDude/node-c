import { type DynamicModule, Module } from '@nestjs/common';

import { RedisEntityModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheHashmap.entities.js';

// the courses are stored in a Redis hashmap, since useHashmap isn't set in the config and it's true by default
@Module({})
export class DataCacheHashmapModule extends RedisEntityModule {
  static register(): DynamicModule {
    return RedisEntityModule.register({
      folderData: FolderData,
      moduleClass: DataCacheHashmapModule,
      moduleName: Constants.DATA_CACHE_HASHMAP_MODULE_NAME
    });
  }
}
