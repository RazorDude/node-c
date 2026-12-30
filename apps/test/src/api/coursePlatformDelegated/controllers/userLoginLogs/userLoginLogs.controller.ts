import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  APIEntityMethod,
  AccessControlContext,
  DefaultDtos
} from '@node-c/api-common';
import { type RequestWithLocals } from '@node-c/api-http';
import { RESTAPIEntityController } from '@node-c/api-rest';
import { type DomainFindPrivateOptions } from '@node-c/core';

import { DataAuditUserLoginLogsStatistics } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.definitions.js';
import { DataAuditUserLoginLog } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.entity.js';
import { DomainCoursePlatformDelegatedUserLoginLogsService } from '../../../../domain/coursePlatformDelegated/services/userLoginLogs/userLoginLogs.service.js';

import { APICoursePlatformDelegatedUserLoginLogsDeleteDto } from './dto/delete.dto.js';
import { APICoursePlatformDelegatedUserLoginLogsFindDto } from './dto/find.dto.js';
import { APICoursePlatformDelegatedUserLoginLogsGetStatisticsDto } from './dto/getStatistics.dto.js';

@AccessControlContext('CoursePlatformUserLoginLogsEntityController')
@Injectable()
@Controller('userLoginLogs')
export class APICoursePlatformDelegatedUserLoginLogsEntityController extends RESTAPIEntityController<
  DataAuditUserLoginLog,
  DomainCoursePlatformDelegatedUserLoginLogsService,
  Omit<DefaultDtos<DataAuditUserLoginLog>, 'Delete' | 'Find'> & {
    Delete: APICoursePlatformDelegatedUserLoginLogsDeleteDto;
    Find: APICoursePlatformDelegatedUserLoginLogsFindDto;
  }
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedUserLoginLogsService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      {
        ...RESTAPIEntityController.getDefaultDtos<DataAuditUserLoginLog>(),
        delete: APICoursePlatformDelegatedUserLoginLogsDeleteDto,
        find: APICoursePlatformDelegatedUserLoginLogsFindDto
      },
      reflector,
      [APIEntityMethod.Delete, APIEntityMethod.Find, APIEntityMethod.Update]
    );
  }

  protected getPrivateOptions(
    req: RequestWithLocals<unknown>
  ): DomainFindPrivateOptions {
    return {
      ...super.getPrivateOptions(req),
      withDeleted: req.query.withDeleted === 'true'
    };
  }

  @Get('statistics')
  getStatistics(
    @Query() query: APICoursePlatformDelegatedUserLoginLogsGetStatisticsDto
  ): Promise<DataAuditUserLoginLogsStatistics> {
    return this.domainEntityService.getStatistics(query);
  }
}
