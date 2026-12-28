import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod, AccessControlContext } from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { DataAuditUserLoginLogsStatistics } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.definitions.js';
import { DataAuditUserLoginLog } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.entity.js';
import { DomainCoursePlatformDelegatedUserLoginLogsService } from '../../../../domain/coursePlatformDelegated/services/userLoginLogs/userLoginLogs.service.js';

import { APICoursePlatformDelegatedUserLoginLogsGetStatisticsDto } from './dto/getStatistics.dto.js';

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
      [APIEntityMethod.Delete, APIEntityMethod.Find, APIEntityMethod.Update]
    );
  }

  @Get('statistics')
  getStatistics(
    @Query() query: APICoursePlatformDelegatedUserLoginLogsGetStatisticsDto
  ): Promise<DataAuditUserLoginLogsStatistics> {
    return this.domainEntityService.getStatistics(query);
  }
}
