import { type DynamicModule, Module } from '@nestjs/common';

import { RedisEntityModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheClusterHashmap.entities.js';
import { type DataCacheClusterHashmapCoursesEntityModuleOptions } from './entities/courses/courses.definitions.js';

@Module({})
export class DataCacheClusterHashmapModule extends RedisEntityModule {
  static register(): DynamicModule {
    return RedisEntityModule.register({
      folderData: FolderData,
      moduleClass: DataCacheClusterHashmapModule,
      moduleName: Constants.DATA_CACHE_CLUSTER_HASHMAP_MODULE_NAME,
      registerOptionsPerEntityModule: {
        DataCacheClusterHashmapCoursesEntityModule: {
          dataModuleName: Constants.DATA_CACHE_CLUSTER_HASHMAP_MODULE_NAME
        } satisfies DataCacheClusterHashmapCoursesEntityModuleOptions
      }
    });
  }
}
