import * as crypto from 'node:crypto';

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
  DomainUpdateOptions,
  DomainUpdatePrivateOptions,
  DomainUpdateResult,
  LoggerService
} from '@node-c/core';

import { DataAuditEntityAuditLog } from '../../../../data/audit/entities/entityAuditLogs/entityAuditLogs.entity.js';
import { DataAuditEntityAuditLogsService } from '../../../../data/audit/entities/entityAuditLogs/entityAuditLogs.service.js';
import { DataCacheCoursesEntityService } from '../../../../data/cache/entities/cache.entities.js';
import { DataCacheHashmapCoursesEntityService } from '../../../../data/cacheHashmap/entities/cacheHashmap.entities.js';
import { DataDBCourse } from '../../../../data/db/entities/courses/courses.entity.js';
import { DataDBCoursesService } from '../../../../data/db/entities/courses/courses.service.js';

@Injectable()
export class DomainCoursePlatformDelegatedCoursesService extends DomainEntityService<
  DataDBCourse,
  DataDBCoursesService,
  DomainEntityServiceDefaultData<DataDBCourse>,
  {
    cache: DataCacheCoursesEntityService;
    cacheHashmap: DataCacheHashmapCoursesEntityService;
  }
> {
  // oxlint-disable-next-line eslint/max-params -- DI in constructor.
  constructor(
    protected cache: DataCacheCoursesEntityService,
    protected cacheHashmap: DataCacheHashmapCoursesEntityService,
    dataEntityService: DataDBCoursesService,
    protected entityAuditLogsService: DataAuditEntityAuditLogsService,
    logger: LoggerService
  ) {
    super(dataEntityService, undefined, logger, { cache, cacheHashmap });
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
    const auditLogs: DataAuditEntityAuditLog[] = [];
    const { result: createdItems } = bulkCreateResult;
    for (const i in createdItems) {
      const createdItem = createdItems[i];
      auditLogs.push(
        this.getAuditLog('create', {
          dataAfter: createdItem,
          entityPrimaryKeyValue: String(createdItem.id)
        })
      );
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
    const createResult = await super.create(data, options, privateOptions);
    await this.entityAuditLogsService.create(
      this.getAuditLog('create', {
        dataAfter: createResult.result,
        entityPrimaryKeyValue: String(createResult.result.id)
      }),
      { forceTransaction: true }
    );
    return createResult;
  }

  async delete(
    options: DomainDeleteOptions,
    privateOptions?: DomainDeletePrivateOptions
  ): Promise<DomainDeleteResult<DataDBCourse>> {
    const deleteResult = await super.delete(options, privateOptions);
    const { filters } = options;
    await this.entityAuditLogsService.bulkCreate(
      [
        this.getAuditLog('delete', {
          dataAfter: {},
          dataBefore: { count: deleteResult.result.count },
          entityPrimaryKeyValue: JSON.stringify(filters.id ?? ''),
          entityPrimaryKeysAdditionalData: { filters }
        })
      ],
      { forceTransaction: true }
    );
    return deleteResult;
  }

  async update(
    data: Partial<DataDBCourse>,
    options: DomainUpdateOptions,
    privateOptions?: DomainUpdatePrivateOptions
  ): Promise<DomainUpdateResult<DataDBCourse>> {
    const updateResult = await super.update(data, options, privateOptions);
    const { filters } = options;
    await this.entityAuditLogsService.bulkCreate(
      [
        this.getAuditLog('update', {
          dataAfter: data,
          entityPrimaryKeyValue: JSON.stringify(filters.id ?? ''),
          entityPrimaryKeysAdditionalData: { filters }
        })
      ],
      { forceTransaction: true }
    );
    return updateResult;
  }

  protected getAuditLog(
    action: string,
    data: {
      dataAfter: object;
      dataBefore?: object;
      entityPrimaryKeyValue: string;
      entityPrimaryKeysAdditionalData?: object;
    }
  ): DataAuditEntityAuditLog {
    return {
      ...data,
      action,
      datetime: new Date()
        .toISOString()
        .replace('T', ' ')
        .replace(/\.\d+Z$/u, ''),
      entityName: 'course',
      id: crypto.randomUUID()
    };
  }
}
