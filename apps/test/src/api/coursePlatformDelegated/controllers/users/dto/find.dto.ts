import { FindDto, dtoTransformBoolean } from '@node-c/api-common';
import { type GenericObject } from '@node-c/core';

import { Transform } from 'class-transformer';
import { IsBoolean, IsObject, IsOptional } from 'class-validator';

export class APICoursePlatformDelegatedUsersFindDto extends FindDto {
  @IsBoolean()
  @IsOptional()
  @Transform(dtoTransformBoolean)
  withDeleted?: boolean;

  @IsObject()
  @IsOptional()
  withDeletedPerRelation?: GenericObject;
}
