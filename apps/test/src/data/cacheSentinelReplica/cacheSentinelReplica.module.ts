import { type DynamicModule, Module } from '@nestjs/common';

import { RedisEntityModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheSentinelReplica.entities.js';

@Module({})
export class DataCacheSentinelReplicaModule extends RedisEntityModule {
  static register(): DynamicModule {
    return RedisEntityModule.register({
      folderData: FolderData,
      moduleClass: DataCacheSentinelReplicaModule,
      moduleName: Constants.DATA_CACHE_SENTINEL_REPLICA_MODULE_NAME
    });
  }
}
