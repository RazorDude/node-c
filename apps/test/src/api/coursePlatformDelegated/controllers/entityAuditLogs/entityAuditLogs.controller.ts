import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { AccessControlContext } from '@node-c/api-http';
import { RESTAPIEntityController } from '@node-c/api-rest';
import { LoggerService } from '@node-c/core';

import { DataAuditEntityAuditLog } from '../../../../data/audit/entities/entityAuditLogs/entityAuditLogs.entity.js';
import { DomainCoursePlatformDelegatedEntityAuditLogsService } from '../../../../domain/coursePlatformDelegated/services/entityAuditLogs/entityAuditLogs.service.js';

// all routes are enabled, even though the domain service only allows reading the entries
@AccessControlContext({
  context: 'CoursePlatformEntityAuditLogsEntityController',
  resourceMap: { bulkCreate: 'create' }
})
@Injectable()
@Controller('entityAuditLogs')
export class APICoursePlatformDelegatedEntityAuditLogsEntityController extends RESTAPIEntityController<
  DataAuditEntityAuditLog,
  DomainCoursePlatformDelegatedEntityAuditLogsService
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedEntityAuditLogsService,
    logger: LoggerService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataAuditEntityAuditLog>(),
      logger,
      reflector,
      ['bulkCreate', 'create', 'delete', 'find', 'findOne', 'update']
    );
  }
}
