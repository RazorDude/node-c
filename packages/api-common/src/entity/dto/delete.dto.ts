import {
  DataDeleteOptions,
  DomainDataServicesKey,
  DomainDeleteOptions,
  type GenericObject
} from '@node-c/core';

import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsNotEmptyObject,
  IsObject,
  IsOptional,
  ValidateNested
} from 'class-validator';

import {
  BaseAdditionalServiceOptionsOverridesDto,
  BaseDto
} from './base.dto.js';

// the filters aren't in the base class, because its @IsOptional would make them optional in DeleteDto too
export class BaseDeleteDto implements Omit<DataDeleteOptions, 'filters'> {
  @IsBoolean()
  @IsOptional()
  returnOriginalItems?: boolean;
}

export class DeleteAdditionalServiceOptionsOverridesDto
  extends BaseDeleteDto
  implements BaseAdditionalServiceOptionsOverridesDto
{
  @IsNotEmptyObject()
  @IsOptional()
  filterByFirstServiceResultFields?: GenericObject<string>;

  @IsNotEmptyObject()
  @IsObject()
  @IsOptional()
  filters?: GenericObject;

  @IsBoolean()
  @IsOptional()
  returnData?: boolean;

  @IsBoolean()
  @IsOptional()
  runOnNoFirstServiceResultOnly?: boolean;
}

export class DeleteDto
  extends BaseDeleteDto
  implements BaseDto, DomainDeleteOptions
{
  @IsArray()
  @IsOptional()
  dataServices?: DomainDataServicesKey[];

  @IsDefined()
  @IsNotEmptyObject()
  @IsObject()
  filters: GenericObject<unknown>;

  @IsNotEmptyObject()
  @IsOptional()
  @Type(() => DeleteAdditionalServiceOptionsOverridesDto)
  @ValidateNested({ each: true })
  declare optionsOverridesByService?: GenericObject<DeleteAdditionalServiceOptionsOverridesDto>;
}
