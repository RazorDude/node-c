import { FindDto, dtoTransformBoolean } from '@node-c/api-common';

import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

export class APICoursePlatformDelegatedUserLoginLogsFindDto extends FindDto {
  @IsBoolean()
  @IsOptional()
  @Transform(dtoTransformBoolean)
  withDeleted?: boolean;
}
