import { type DynamicModule, Module } from '@nestjs/common';

import { RedisEntityModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cache.entities.js';

@Module({})
export class DataCacheModule extends RedisEntityModule {
  static register(): DynamicModule {
    return RedisEntityModule.register({
      exports: [],
      folderData: FolderData,
      moduleClass: DataCacheModule,
      moduleName: Constants.DATA_CACHE_MODULE_NAME,
      providers: []
    });
  }
}
