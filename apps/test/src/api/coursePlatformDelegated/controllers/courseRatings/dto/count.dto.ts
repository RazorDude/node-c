import { dtoTransformBoolean } from '@node-c/api-common';
import { type GenericObject } from '@node-c/core';
import { type CountOptions } from '@node-c/data-rdb';

import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsObject,
  IsOptional,
  ValidateIf
} from 'class-validator';

export class APICoursePlatformDelegatedCourseRatingsCountDto implements CountOptions {
  @IsDefined()
  @IsObject()
  @ValidateIf(
    (dto: APICoursePlatformDelegatedCourseRatingsCountDto) =>
      !dto.findAll || typeof dto.filters !== 'undefined'
  )
  filters?: GenericObject;

  @IsBoolean()
  @IsOptional()
  @Transform(dtoTransformBoolean)
  findAll?: boolean;
}
