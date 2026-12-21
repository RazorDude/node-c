import { type DynamicModule, Module } from '@nestjs/common';

import { Constants as CoreConstants } from '@node-c/core';

import { Constants } from '../common/definitions/common.constants.js';
import { RedisStoreService } from '../store/redis.store.service.js';

import { RedisEntityRepositoryModuleOptions } from './redis.entity.repository.definitions.js';
import { RedisEntityRepositoryService } from './redis.entity.repository.service.js';

@Module({})
export class RedisEntityRepositoryModule {
  static register<Entity>(
    options: RedisEntityRepositoryModuleOptions
  ): DynamicModule {
    const { dataModuleName, schema } = options;
    return {
      module: RedisEntityRepositoryModule,
      imports: [],
      providers: [
        {
          provide: Constants.REDIS_ENTITY_REPOSITORY_SCHEMA,
          useValue: schema
        },
        { provide: CoreConstants.DATA_MODULE_NAME, useValue: dataModuleName },
        {
          provide: RedisStoreService,
          useFactory: (
            redisStoreService: RedisStoreService
          ): RedisStoreService => redisStoreService,
          inject: [
            `${dataModuleName}${Constants.REDIS_CLIENT_STORE_SERVICE_SUFFIX}`
          ]
        },
        RedisEntityRepositoryService<Entity>
      ],
      exports: [
        CoreConstants.DATA_MODULE_NAME,
        RedisEntityRepositoryService<Entity>
      ]
    };
  }
}
