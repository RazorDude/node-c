import { Inject, Injectable } from '@nestjs/common';

import {
  ClickHouseDBEntityService,
  ClickHouseDBRepository
} from '@node-c/data-clickhouse';
import { Constants } from '@node-c/data-rdb';

import {
  DataAuditUserLoginLog,
  DataAuditUserLoginLogEntitySchema
} from './userLoginLogs.entity.js';

@Injectable()
export class DataAuditUserLoginLogsService extends ClickHouseDBEntityService<DataAuditUserLoginLog> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: ClickHouseDBRepository<DataAuditUserLoginLog>
  ) {
    super(repository, DataAuditUserLoginLogEntitySchema);
  }
}
