import { dtoTransformBoolean } from '@node-c/api-common';
import { type GenericObject } from '@node-c/core';
import { type CountOptions } from '@node-c/data-redis';

import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsObject,
  IsOptional,
  ValidateIf
} from 'class-validator';

export class APICoursePlatformDelegatedUserTournamentsProgressCountDto implements CountOptions {
  @IsDefined()
  @IsObject()
  @ValidateIf(
    (dto: APICoursePlatformDelegatedUserTournamentsProgressCountDto) =>
      !dto.findAll || typeof dto.filters !== 'undefined'
  )
  filters?: GenericObject;

  @IsBoolean()
  @IsOptional()
  @Transform(dtoTransformBoolean)
  findAll?: boolean;
}
