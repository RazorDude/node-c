import { Injectable } from '@nestjs/common';

import { DomainEntityService } from '@node-c/core';

import {
  DataAuditUserLoginLogsGetStatisticsOptions,
  DataAuditUserLoginLogsStatistics
} from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.definitions.js';
import { DataAuditUserLoginLog } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.entity.js';
import { DataAuditUserLoginLogsService } from '../../../../data/audit/entities/userLoginLogs/userLoginLogs.service.js';

@Injectable()
export class DomainCoursePlatformDelegatedUserLoginLogsService extends DomainEntityService<
  DataAuditUserLoginLog,
  DataAuditUserLoginLogsService
> {
  constructor(dataEntityService: DataAuditUserLoginLogsService) {
    super(dataEntityService);
  }

  async getStatistics(
    options: DataAuditUserLoginLogsGetStatisticsOptions
  ): Promise<DataAuditUserLoginLogsStatistics> {
    return await this.dataEntityService.getStatistics(options);
  }
}
