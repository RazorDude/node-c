import { Injectable } from '@nestjs/common';

import {
  DomainBulkCreateOptions,
  DomainBulkCreatePrivateOptions,
  DomainBulkCreateResult,
  DomainCreateOptions,
  DomainCreatePrivateOptions,
  DomainCreateResult,
  DomainDataEntityServiceType,
  DomainDeleteOptions,
  DomainDeletePrivateOptions,
  DomainDeleteResult,
  DomainEntityService,
  DomainEntityServiceDefaultData,
  DomainUpdateOptions,
  DomainUpdatePrivateOptions,
  DomainUpdateResult,
  LoggerService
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
import { DomainCoursePlatformDelegatedCourseBookmarksService } from '../courseBookmarks/courseBookmarks.service.js';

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
  // oxlint-disable-next-line eslint/max-params -- DI in constructor.
  constructor(
    protected cache: DataCacheCoursesEntityService,
    protected cacheCluster: DataCacheClusterCoursesEntityService,
    protected cacheClusterHashmap: DataCacheClusterHashmapCoursesEntityService,
    protected cacheHashmap: DataCacheHashmapCoursesEntityService,
    protected cacheSentinel: DataCacheSentinelCoursesEntityService,
    protected cacheSentinelHashmap: DataCacheSentinelHashmapCoursesEntityService,
    protected cacheSentinelReplica: DataCacheSentinelReplicaCoursesEntityService,
    protected courseBookmarksService: DomainCoursePlatformDelegatedCourseBookmarksService,
    dataEntityService: DataDBCoursesService,
    protected entityAuditLogsService: DataAuditEntityAuditLogsService,
    protected lessonsService: DataDBLessonsService,
    logger: LoggerService
  ) {
    super(dataEntityService, undefined, logger, {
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
    options?: DomainBulkCreateOptions,
    privateOptions?: DomainBulkCreatePrivateOptions
  ): Promise<DomainBulkCreateResult<DataDBCourse>> {
    const bulkCreateResult = await super.bulkCreate(
      data,
      options,
      privateOptions
    );
    const auditLogs: Partial<DataAuditEntityAuditLog>[] = [];
    const { result: createdItems } = bulkCreateResult;
    for (const i in createdItems) {
      const createdItem = createdItems[i];
      auditLogs.push({
        action: 'create',
        dataAfter: createdItem,
        entityName: 'course',
        entityPrimaryKeyValue: String(createdItem.id)
      });
    }
    await this.entityAuditLogsService.bulkCreate(auditLogs, {
      forceTransaction: true
    });
    return bulkCreateResult;
  }

  async create(
    data: Partial<DataDBCourse>,
    options?: DomainCreateOptions,
    privateOptions?: DomainCreatePrivateOptions
  ): Promise<DomainCreateResult<DataDBCourse>> {
    const { dataEntityService, lessonsService } = this;
    const { lessons } = data;
    // lessons without an id are created in the course's transaction, so a failed course create removes them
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
    await this.entityAuditLogsService.create(
      {
        action: 'create',
        dataAfter: createResult.result,
        entityName: 'course',
        entityPrimaryKeyValue: String(createResult.result.id)
      },
      { forceTransaction: true }
    );
    return createResult;
  }

  async delete(
    options: DomainDeleteOptions,
    privateOptions?: DomainDeletePrivateOptions
  ): Promise<DomainDeleteResult<DataDBCourse>> {
    const { dataServices, filters } = options;
    const [firstServiceName] = dataServices || [
      DomainDataEntityServiceType.Main
    ];
    const deletesFromMainService =
      firstServiceName === DomainDataEntityServiceType.Main;
    // the main service finds the courses to delete in its transaction, so its original items are the deleted courses
    const deleteOptions: DomainDeleteOptions = deletesFromMainService
      ? { ...options, returnOriginalItems: true }
      : options;
    const deleteResult = await super.delete(deleteOptions, privateOptions);
    const { count, originalItems: deletedCourses } = deleteResult.result;
    await this.entityAuditLogsService.create(
      {
        action: 'delete',
        dataAfter: {},
        dataBefore: { count },
        entityName: 'course',
        entityPrimaryKeyValue: JSON.stringify(filters.id ?? ''),
        entityPrimaryKeysAdditionalData: { filters }
      },
      { forceTransaction: true }
    );
    if (!deletesFromMainService) {
      return deleteResult;
    }
    if (deletedCourses && deletedCourses.length > 0) {
      const deletedCourseIds: number[] = [];
      for (const course of deletedCourses) {
        deletedCourseIds.push(course.id);
      }
      await this.courseBookmarksService.removeBookmarksOfCourses(
        deletedCourseIds
      );
    }
    return this.omitUnrequestedOriginalItems(deleteResult, options);
  }

  async update(
    data: Partial<DataDBCourse>,
    options: DomainUpdateOptions,
    privateOptions?: DomainUpdatePrivateOptions
  ): Promise<DomainUpdateResult<DataDBCourse>> {
    const updateResult = await super.update(data, options, privateOptions);
    const { filters } = options;
    await this.entityAuditLogsService.create(
      {
        action: 'update',
        dataAfter: data,
        entityName: 'course',
        entityPrimaryKeyValue: JSON.stringify(filters.id ?? ''),
        entityPrimaryKeysAdditionalData: { filters }
      },
      { forceTransaction: true }
    );
    return updateResult;
  }
}
