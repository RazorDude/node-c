import { DeleteDto } from '@node-c/api-common';

import { IsBoolean, IsOptional } from 'class-validator';

export class APICoursePlatformDelegatedUserLoginLogsDeleteDto extends DeleteDto {
  @IsBoolean()
  @IsOptional()
  softDelete?: boolean;
}
