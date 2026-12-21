import { type DynamicModule, Module } from '@nestjs/common';

import { RedisEntityModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheAuthMock.entities.js';

@Module({})
export class DataCacheAuthMockModule extends RedisEntityModule {
  static register(): DynamicModule {
    return RedisEntityModule.register({
      folderData: FolderData,
      moduleClass: DataCacheAuthMockModule,
      moduleName: Constants.DATA_CACHE_AUTH_MOCK_MODULE_NAME
    });
  }
}
