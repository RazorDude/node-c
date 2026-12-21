import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod, AccessControlContext } from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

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
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataAuditEntityAuditLog>(),
      reflector,
      [
        APIEntityMethod.BulkCreate,
        APIEntityMethod.Create,
        APIEntityMethod.Delete,
        APIEntityMethod.Find,
        APIEntityMethod.FindOne,
        APIEntityMethod.Update
      ]
    );
  }
}
