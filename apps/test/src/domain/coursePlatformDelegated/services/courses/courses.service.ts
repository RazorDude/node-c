import { Injectable } from '@nestjs/common';

import {
  DomainBulkCreateOptions,
  DomainBulkCreatePrivateOptions,
  DomainBulkCreateResult,
  DomainCreateOptions,
  DomainCreatePrivateOptions,
  DomainCreateResult,
  DomainDeleteOptions,
  DomainDeletePrivateOptions,
  DomainDeleteResult,
  DomainEntityService,
  DomainEntityServiceDefaultData,
  DomainFindOptions,
  DomainFindPrivateOptions,
  DomainFindResult,
  DomainUpdateOptions,
  DomainUpdatePrivateOptions,
  DomainUpdateResult,
  type GenericObject,
  getNested
} from '@node-c/core';
import { CreateOptions } from '@node-c/data-rdb';

import { DataAuditEntityAuditLog } from '../../../../data/audit/entities/entityAuditLogs/entityAuditLogs.entity.js';
import { DataAuditEntityAuditLogsService } from '../../../../data/audit/entities/entityAuditLogs/entityAuditLogs.service.js';
import { DataCacheCoursesEntityService } from '../../../../data/cache/entities/cache.entities.js';
import { DataCacheClusterCoursesEntityService } from '../../../../data/cacheCluster/entities/cacheCluster.entities.js';
import { DataCacheClusterHashmapCoursesEntityService } from '../../../../data/cacheClusterHashmap/entities/cacheClusterHashmap.entities.js';
import { DataCacheHashmapCoursesEntityService } from '../../../../data/cacheHashmap/entities/cacheHashmap.entities.js';
import { DataCacheSentinelCoursesEntityService } from '../../../../data/cacheSentinel/entities/cacheSentinel.entities.js';
import { DataCacheSentinelHashmapCoursesEntityService } from '../../../../data/cacheSentinelHashmap/entities/cacheSentinelHashmap.entities.js';
import { DataCacheSentinelReplicaCoursesEntityService } from '../../../../data/cacheSentinelReplica/entities/cacheSentinelReplica.entities.js';
import { DataDBCourse } from '../../../../data/db/entities/courses/courses.entity.js';
import { DataDBCoursesService } from '../../../../data/db/entities/courses/courses.service.js';
import { DataDBLessonsService } from '../../../../data/db/entities/lessons/lessons.service.js';
import { DBEntity } from '../../../../data/dbBase/entity/base.db.entity.js';

@Injectable()
export class DomainCoursePlatformDelegatedCoursesService extends DomainEntityService<
  DataDBCourse,
  DataDBCoursesService,
  DomainEntityServiceDefaultData<DataDBCourse>,
  {
    cache: DataCacheCoursesEntityService;
    cacheCluster: DataCacheClusterCoursesEntityService;
    cacheClusterHashmap: DataCacheClusterHashmapCoursesEntityService;
    cacheHashmap: DataCacheHashmapCoursesEntityService;
    cacheSentinel: DataCacheSentinelCoursesEntityService;
    cacheSentinelHashmap: DataCacheSentinelHashmapCoursesEntityService;
    cacheSentinelReplica: DataCacheSentinelReplicaCoursesEntityService;
  }
> {
  protected static readonly ESCAPED_RELATION_FILTER_REGEX = /^\$.+\..+\$$/u;

  // oxlint-disable-next-line eslint/max-params -- DI in constructor.
  constructor(
    protected cache: DataCacheCoursesEntityService,
    protected cacheCluster: DataCacheClusterCoursesEntityService,
    protected cacheClusterHashmap: DataCacheClusterHashmapCoursesEntityService,
    protected cacheHashmap: DataCacheHashmapCoursesEntityService,
    protected cacheSentinel: DataCacheSentinelCoursesEntityService,
    protected cacheSentinelHashmap: DataCacheSentinelHashmapCoursesEntityService,
    protected cacheSentinelReplica: DataCacheSentinelReplicaCoursesEntityService,
    dataEntityService: DataDBCoursesService,
    protected entityAuditLogsService: DataAuditEntityAuditLogsService,
    protected lessonsService: DataDBLessonsService
  ) {
    super(dataEntityService, undefined, {
      cache,
      cacheCluster,
      cacheClusterHashmap,
      cacheHashmap,
      cacheSentinel,
      cacheSentinelHashmap,
      cacheSentinelReplica
    });
  }

  async bulkCreate(
    data: Partial<DataDBCourse>[],
    options: DomainBulkCreateOptions,
    privateOptions: DomainBulkCreatePrivateOptions
  ): Promise<DomainBulkCreateResult<DataDBCourse>> {
    const bulkCreateResult = await super.bulkCreate(
      data,
      options,
      privateOptions
    );
    const auditLogs: Partial<DataAuditEntityAuditLog>[] = [];
    const { result: createdItems } = bulkCreateResult;
    const { requestId, source, userId } = privateOptions;
    for (const i in createdItems) {
      const createdItem = createdItems[i];
      auditLogs.push({
        action: 'create',
        dataAfter: createdItem,
        entityName: 'course',
        entityPrimaryKeyValue: this.getAuditPrimaryKeyValue(createdItem),
        requestId,
        source,
        userId
      });
    }
    await this.entityAuditLogsService.bulkCreate(auditLogs);
    return bulkCreateResult;
  }

  async create(
    data: Partial<DataDBCourse>,
    options: DomainCreateOptions | undefined,
    privateOptions: DomainCreatePrivateOptions
  ): Promise<DomainCreateResult<DataDBCourse>> {
    const { dataEntityService, lessonsService } = this;
    const { lessons } = data;
    const createResult = Array.isArray(lessons)
      ? await dataEntityService.transaction(async (transactionManager) => {
          const courseLessons: Partial<DBEntity>[] = [];
          const newLessons: Partial<DBEntity>[] = [];
          for (const lesson of lessons) {
            const { id } = lesson;
            if (typeof id === 'undefined') {
              newLessons.push(lesson);
              continue;
            }
            courseLessons.push({ id });
          }
          if (newLessons.length > 0) {
            const createdLessons = await lessonsService.bulkCreate(newLessons, {
              transactionManager
            });
            for (const createdLesson of createdLessons) {
              courseLessons.push({ id: createdLesson.id });
            }
          }
          const createOptions: DomainCreateOptions<CreateOptions> = {
            ...options,
            transactionManager
          };
          return await super.create(
            { ...data, lessons: courseLessons },
            createOptions,
            privateOptions
          );
        })
      : await super.create(data, options, privateOptions);
    const { requestId, source, userId } = privateOptions;
    await this.entityAuditLogsService.create(
      {
        action: 'create',
        dataAfter: createResult.result,
        entityName: 'course',
        entityPrimaryKeyValue: this.getAuditPrimaryKeyValue(
          createResult.result
        ),
        requestId,
        source,
        userId
      },
      { forceTransaction: true }
    );
    return createResult;
  }

  async delete(
    options: DomainDeleteOptions,
    privateOptions: DomainDeletePrivateOptions
  ): Promise<DomainDeleteResult<DataDBCourse>> {
    const { filters } = options;
    const deleteResult = await super.delete(
      { ...options, returnOriginalItems: true },
      privateOptions
    );
    const { count, originalItems } = deleteResult.result;
    const { requestId, source, userId } = privateOptions;
    await this.entityAuditLogsService.create(
      {
        action: 'delete',
        dataAfter: {},
        dataBefore: { count, items: originalItems },
        entityName: 'course',
        entityPrimaryKeyValue: JSON.stringify(filters.id ?? ''),
        entityPrimaryKeysAdditionalData: { filters },
        requestId,
        source,
        userId
      },
      { forceTransaction: true }
    );
    return this.omitUnrequestedOriginalItems(deleteResult, options);
  }

  async find(
    options: DomainFindOptions,
    privateOptions?: DomainFindPrivateOptions
  ): Promise<DomainFindResult<DataDBCourse>> {
    const { filters } = options;
    if (!filters) {
      return await super.find(options, privateOptions);
    }
    const normalizedFilters: GenericObject = {};
    for (const key in filters) {
      if (
        DomainCoursePlatformDelegatedCoursesService.ESCAPED_RELATION_FILTER_REGEX.test(
          key
        )
      ) {
        normalizedFilters[key.slice(1, -1)] = getNested(filters, key, {
          removeNestedFieldEscapeSign: false
        }).unifiedValue;
        continue;
      }
      normalizedFilters[key] = filters[key];
    }
    return await super.find(
      { ...options, filters: normalizedFilters },
      privateOptions
    );
  }

  // This is only being done this way in order to use the getPrimaryKeys method for test coverage.
  protected getAuditPrimaryKeyValue(course: DataDBCourse): string {
    const primaryKeys = this.dataEntityService.getPrimaryKeys();
    const primaryKeyValues: string[] = [];
    for (const primaryKey of primaryKeys) {
      primaryKeyValues.push(String(getNested(course, primaryKey).unifiedValue));
    }
    return primaryKeyValues.join('-');
  }

  async update(
    data: Partial<DataDBCourse>,
    options: DomainUpdateOptions,
    privateOptions: DomainUpdatePrivateOptions
  ): Promise<DomainUpdateResult<DataDBCourse>> {
    const updateResult = await super.update(data, options, privateOptions);
    const { filters } = options;
    const { requestId, source, userId } = privateOptions;
    await this.entityAuditLogsService.create(
      {
        action: 'update',
        dataAfter: data,
        entityName: 'course',
        entityPrimaryKeyValue: JSON.stringify(filters.id ?? ''),
        entityPrimaryKeysAdditionalData: { filters },
        requestId,
        source,
        userId
      },
      { forceTransaction: true }
    );
    return updateResult;
  }
}
