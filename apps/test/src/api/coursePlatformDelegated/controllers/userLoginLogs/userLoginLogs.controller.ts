import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { AccessControlContext } from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { DataAuditUserLoginLog } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.entity.js';
import { DomainCoursePlatformDelegatedUserLoginLogsService } from '../../../../domain/coursePlatformDelegated/services/userLoginLogs/userLoginLogs.service.js';

@AccessControlContext('CoursePlatformUserLoginLogsEntityController')
@Injectable()
@Controller('userLoginLogs')
export class APICoursePlatformDelegatedUserLoginLogsEntityController extends RESTAPIEntityController<
  DataAuditUserLoginLog,
  DomainCoursePlatformDelegatedUserLoginLogsService
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedUserLoginLogsService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataAuditUserLoginLog>(),
      reflector,
      ['delete', 'find']
    );
  }
}
