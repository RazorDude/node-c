import { Injectable } from '@nestjs/common';

import { DomainEntityService, DomainMethod } from '@node-c/core';

import { DataAuditEntityAuditLog } from '../../../../data/audit/entities/entityAuditLogs/entityAuditLogs.entity.js';
import { DataAuditEntityAuditLogsService } from '../../../../data/audit/entities/entityAuditLogs/entityAuditLogs.service.js';

// the entries are written only by the courses domain service, through the data service
@Injectable()
export class DomainCoursePlatformDelegatedEntityAuditLogsService extends DomainEntityService<
  DataAuditEntityAuditLog,
  DataAuditEntityAuditLogsService
> {
  constructor(dataEntityService: DataAuditEntityAuditLogsService) {
    super(dataEntityService, [DomainMethod.Find, DomainMethod.FindOne]);
  }
}
