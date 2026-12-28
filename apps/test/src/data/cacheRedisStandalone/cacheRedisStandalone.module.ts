import { type DynamicModule, Module } from '@nestjs/common';

import { RedisEntityModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheRedisStandalone.entities.js';

@Module({})
export class DataCacheRedisStandaloneModule extends RedisEntityModule {
  static register(): DynamicModule {
    return RedisEntityModule.register({
      folderData: FolderData,
      moduleClass: DataCacheRedisStandaloneModule,
      moduleName: Constants.DATA_CACHE_REDIS_STANDALONE_MODULE_NAME
    });
  }
}
