import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import * as NodeCApiCommon from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { DataAuditUserLoginLog } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.entity.js';
import { DomainCoursePlatformStandaloneUserLoginLogsService } from '../../../../domain/coursePlatformStandalone/services/userLoginLogs/userLoginLogs.service.js';

@NodeCApiCommon.AccessControlContext(
  'CoursePlatformUserLoginLogsEntityController'
)
@Injectable()
@Controller('userLoginLogs')
export class APICoursePlatformStandaloneUserLoginLogsEntityController extends RESTAPIEntityController<
  DataAuditUserLoginLog,
  DomainCoursePlatformStandaloneUserLoginLogsService
> {
  constructor(
    domainEntityService: DomainCoursePlatformStandaloneUserLoginLogsService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataAuditUserLoginLog>(),
      reflector,
      [
        NodeCApiCommon.APIEntityMethod.Delete,
        NodeCApiCommon.APIEntityMethod.Find,
        NodeCApiCommon.APIEntityMethod.FindOne
      ]
    );
  }
}
