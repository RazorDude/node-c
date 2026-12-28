import { dtoTransformNumber } from '@node-c/api-common';

import { Transform, Type } from 'class-transformer';
import { IsDefined, IsNumber, IsObject, ValidateNested } from 'class-validator';

import { DataAuditUserLoginLogsGetStatisticsOptions } from '../../../../../data/audit/entities/userLoginLogs/userLoginLogs.definitions.js';

export class APICoursePlatformDelegatedUserLoginLogsGetStatisticsFiltersDto {
  @IsDefined()
  @IsNumber()
  @Transform(dtoTransformNumber)
  userId: number;
}

export class APICoursePlatformDelegatedUserLoginLogsGetStatisticsDto implements DataAuditUserLoginLogsGetStatisticsOptions {
  @IsDefined()
  @IsObject()
  @Type(() => APICoursePlatformDelegatedUserLoginLogsGetStatisticsFiltersDto)
  @ValidateNested()
  filters: APICoursePlatformDelegatedUserLoginLogsGetStatisticsFiltersDto;
}
