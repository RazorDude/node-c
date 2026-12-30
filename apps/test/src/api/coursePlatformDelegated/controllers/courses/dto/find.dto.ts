import {
  FindWithSaveAddtionalOptionsDto,
  dtoTransformBoolean
} from '@node-c/api-common';

import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

export class APICoursePlatformDelegatedCoursesFindDto extends FindWithSaveAddtionalOptionsDto {
  @IsBoolean()
  @IsOptional()
  @Transform(dtoTransformBoolean)
  withDeleted?: boolean;
}
