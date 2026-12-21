import { DynamicModule } from '@nestjs/common';

import { loadDynamicModules } from '@node-c/core';

import { RedisStoreModule } from '../store/redis.store.module.js';

import { RedisEntityModuleOptions } from './redis.entity.module.definitions.js';

export class RedisEntityModule {
  static register(options: RedisEntityModuleOptions): DynamicModule {
    const {
      folderData,
      imports: additionalImports,
      moduleClass,
      moduleName
    } = options;
    const {
      atEnd: importsAtEnd,
      postStore: importsPostStore,
      preStore: importsPreStore
    } = additionalImports || {};
    const { modules } = loadDynamicModules(folderData, {
      moduleRegisterOptions: options.entityModuleRegisterOptions,
      registerOptionsPerModule: options.registerOptionsPerEntityModule
    });
    return {
      global: true,
      module: moduleClass as DynamicModule['module'],
      imports: [
        ...(importsPreStore || []),
        RedisStoreModule.register({ dataModuleName: moduleName }),
        ...(importsPostStore || []),
        ...(modules || []),
        ...(importsAtEnd || [])
      ],
      providers: [...(options.providers || [])],
      exports: [...(modules || []), ...(options.exports || [])]
    };
  }
}
