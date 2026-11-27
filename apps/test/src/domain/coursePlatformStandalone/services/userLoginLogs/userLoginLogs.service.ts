import { Injectable } from '@nestjs/common';

import { DomainEntityService, DomainMethod, LoggerService } from '@node-c/core';

import { DataAuditUserLoginLog } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.entity.js';
import { DataAuditUserLoginLogsService } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.service.js';

@Injectable()
export class DomainCoursePlatformStandaloneUserLoginLogsService extends DomainEntityService<
  DataAuditUserLoginLog,
  DataAuditUserLoginLogsService
> {
  constructor(
    dataEntityService: DataAuditUserLoginLogsService,
    logger: LoggerService
  ) {
    super(dataEntityService, [DomainMethod.Delete, DomainMethod.Find], logger);
  }
}
