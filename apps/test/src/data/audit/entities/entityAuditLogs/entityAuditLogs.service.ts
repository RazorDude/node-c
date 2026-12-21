import { Inject, Injectable } from '@nestjs/common';

import {
  ClickHouseDBEntityService,
  ClickHouseDBRepository
} from '@node-c/data-clickhouse';
import { Constants } from '@node-c/data-rdb';

import {
  DataAuditEntityAuditLog,
  DataAuditEntityAuditLogEntitySchema
} from './entityAuditLogs.entity.js';

@Injectable()
export class DataAuditEntityAuditLogsService extends ClickHouseDBEntityService<DataAuditEntityAuditLog> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: ClickHouseDBRepository<DataAuditEntityAuditLog>
  ) {
    super(repository, DataAuditEntityAuditLogEntitySchema);
  }
}
