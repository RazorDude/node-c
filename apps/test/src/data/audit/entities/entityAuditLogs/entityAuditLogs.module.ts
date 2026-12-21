import { Module } from '@nestjs/common';

import { ClickHouseDBRepositoryModule } from '@node-c/data-clickhouse';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataAuditEntityAuditLogEntitySchema } from './entityAuditLogs.entity.js';
import { DataAuditEntityAuditLogsService } from './entityAuditLogs.service.js';

@Module({
  imports: [
    ClickHouseDBRepositoryModule.register({
      entitySchema: DataAuditEntityAuditLogEntitySchema,
      dataModuleName: Constants.DATA_AUDIT_MODULE_NAME
    })
  ],
  providers: [DataAuditEntityAuditLogsService],
  exports: [DataAuditEntityAuditLogsService]
})
export class DataAuditEntityAuditLogsModule {}
