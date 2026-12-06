import { type DynamicModule, Module } from '@nestjs/common';

import { RedisModule } from '@node-c/data-redis';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/cacheSentinelReplica.entities.js';

@Module({})
export class DataCacheSentinelReplicaModule extends RedisModule {
  static register(): DynamicModule {
    return RedisModule.register({
      folderData: FolderData,
      moduleClass: DataCacheSentinelReplicaModule,
      moduleName: Constants.DATA_CACHE_SENTINEL_REPLICA_MODULE_NAME
    });
  }
}
