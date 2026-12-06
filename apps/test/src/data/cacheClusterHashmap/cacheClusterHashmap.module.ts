import { type DynamicModule, Module } from '@nestjs/common';

import { RedisModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheClusterHashmap.entities.js';

@Module({})
export class DataCacheClusterHashmapModule extends RedisModule {
  static register(): DynamicModule {
    return RedisModule.register({
      folderData: FolderData,
      moduleClass: DataCacheClusterHashmapModule,
      moduleName: Constants.DATA_CACHE_CLUSTER_HASHMAP_MODULE_NAME
    });
  }
}
