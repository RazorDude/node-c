import { Inject, Injectable } from '@nestjs/common';

import {
  ClickHouseDBEntityService,
  ClickHouseDBRepository
} from '@node-c/data-clickhouse';
import { Constants } from '@node-c/data-rdb';

import {
  DataAuditUserLoginLogsGetStatisticsOptions,
  DataAuditUserLoginLogsStatistics
} from './userLoginLogs.definitions.js';
import {
  DataAuditUserLoginLog,
  DataAuditUserLoginLogEntitySchema
} from './userLoginLogs.entity.js';

@Injectable()
export class DataAuditUserLoginLogsService extends ClickHouseDBEntityService<DataAuditUserLoginLog> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: ClickHouseDBRepository<DataAuditUserLoginLog>
  ) {
    super(repository, DataAuditUserLoginLogEntitySchema);
  }

  // the find options have no aggregate functions
  async getStatistics(
    options: DataAuditUserLoginLogsGetStatisticsOptions
  ): Promise<DataAuditUserLoginLogsStatistics> {
    const { userId } = options.filters;
    const {
      data: [statistics]
    } = await this.entityManager.query<{
      data: DataAuditUserLoginLogsStatistics[];
    }>(
      'select avg(durationInSeconds) as averageDurationInSeconds, toUInt32(count()) as loginCount, ' +
        'toUInt32(countIf(mfaUsed)) as mfaLoginCount from userLoginLogs where userId = {userId:UInt64} and deletedAt is null',
      [{ field: 'userId', value: userId }]
    );
    return statistics;
  }
}
