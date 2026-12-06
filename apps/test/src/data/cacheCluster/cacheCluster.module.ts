import { type DynamicModule, Module } from '@nestjs/common';

import { RedisModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheCluster.entities.js';

@Module({})
export class DataCacheClusterModule extends RedisModule {
  static register(): DynamicModule {
    return RedisModule.register({
      folderData: FolderData,
      moduleClass: DataCacheClusterModule,
      moduleName: Constants.DATA_CACHE_CLUSTER_MODULE_NAME
    });
  }
}
