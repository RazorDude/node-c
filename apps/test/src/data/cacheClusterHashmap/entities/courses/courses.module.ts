import { type DynamicModule, Module } from '@nestjs/common';

import { RedisEntityRepositoryModule } from '@node-c/data-redis';

import {
  type DataCacheCourse,
  DataCacheCourseEntitySchema
} from '../../../cache/entities/courses/courses.entity.js';

import { DataCacheClusterHashmapCoursesEntityModuleOptions } from './courses.definitions.js';
import { DataCacheClusterHashmapCoursesEntityService } from './courses.service.js';

@Module({})
export class DataCacheClusterHashmapCoursesEntityModule {
  static register(
    options: DataCacheClusterHashmapCoursesEntityModuleOptions
  ): DynamicModule {
    return {
      exports: [DataCacheClusterHashmapCoursesEntityService],
      imports: [
        RedisEntityRepositoryModule.register<DataCacheCourse>({
          dataModuleName: options.dataModuleName,
          schema: DataCacheCourseEntitySchema
        })
      ],
      module: DataCacheClusterHashmapCoursesEntityModule,
      providers: [DataCacheClusterHashmapCoursesEntityService]
    };
  }
}
