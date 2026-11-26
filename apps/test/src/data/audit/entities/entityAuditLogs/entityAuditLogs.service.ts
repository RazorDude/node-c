import * as crypto from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import { ConfigProviderService, LoggerService } from '@node-c/core';
import {
  ClickHouseDBEntityService,
  ClickHouseDBRepository
} from '@node-c/data-clickhouse';
import {
  BulkCreateOptions,
  BulkCreatePrivateOptions,
  Constants,
  CreateOptions,
  CreatePrivateOptions,
  SQLQueryBuilderService
} from '@node-c/data-rdb';

import {
  DataAuditEntityAuditLog,
  DataAuditEntityAuditLogEntity
} from './entityAuditLogs.entity.js';

@Injectable()
export class DataAuditEntityAuditLogsService extends ClickHouseDBEntityService<DataAuditEntityAuditLog> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    qb: SQLQueryBuilderService,
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: ClickHouseDBRepository<DataAuditEntityAuditLog>
  ) {
    super(
      configProvider,
      logger,
      qb,
      repository,
      DataAuditEntityAuditLogEntity
    );
  }

  bulkCreate(
    data: Partial<DataAuditEntityAuditLog>[],
    options?: BulkCreateOptions,
    privateOptions?: BulkCreatePrivateOptions
  ): Promise<DataAuditEntityAuditLog[]> {
    const datetime = this.getCurrentDatetime();
    const auditLogs: Partial<DataAuditEntityAuditLog>[] = [];
    for (const i in data) {
      auditLogs.push({ datetime, id: crypto.randomUUID(), ...data[i] });
    }
    return super.bulkCreate(auditLogs, options, privateOptions);
  }

  create(
    data: Partial<DataAuditEntityAuditLog>,
    options?: CreateOptions,
    privateOptions?: CreatePrivateOptions
  ): Promise<DataAuditEntityAuditLog> {
    return super.create(
      { datetime: this.getCurrentDatetime(), id: crypto.randomUUID(), ...data },
      options,
      privateOptions
    );
  }

  protected getCurrentDatetime(): string {
    return new Date()
      .toISOString()
      .replace('T', ' ')
      .replace(/\.\d+Z$/u, '');
  }
}
