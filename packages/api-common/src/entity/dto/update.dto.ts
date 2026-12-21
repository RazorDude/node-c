import {
  DataUpdateOptions,
  DomainDataServicesKey,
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

import { UpdateBody } from '../api.entity.definitions.js';

import {
  BaseAdditionalServiceOptionsOverridesDto,
  BaseDto
} from './base.dto.js';

// the filters aren't in the base class, because its @IsOptional would make them optional in UpdateDto too
export class BaseUpdateDto implements Omit<DataUpdateOptions, 'filters'> {
  @IsOptional()
  @IsBoolean()
  returnData?: boolean;

  @IsOptional()
  @IsBoolean()
  returnOriginalItems?: boolean;
}

export class UpdateAdditionalServiceOptionsOverridesDto
  extends BaseUpdateDto
  implements BaseAdditionalServiceOptionsOverridesDto
{
  @IsNotEmptyObject()
  @IsOptional()
  filterByFirstServiceResultFields?: GenericObject<string>;

  @IsNotEmptyObject()
  @IsObject()
  @IsOptional()
  filters?: GenericObject<unknown>;

  @IsBoolean()
  @IsOptional()
  runOnNoFirstServiceResultOnly?: boolean;
}

export class UpdateDto<Entity>
  extends BaseUpdateDto
  implements BaseDto, UpdateBody<Entity>
{
  @IsDefined()
  @IsNotEmptyObject()
  @IsObject()
  data: Partial<Entity>;

  @IsArray()
  @IsOptional()
  dataServices?: DomainDataServicesKey[];

  @IsDefined()
  @IsNotEmptyObject()
  @IsObject()
  filters: GenericObject<unknown>;

  @IsNotEmptyObject()
  @IsOptional()
  @Type(() => UpdateAdditionalServiceOptionsOverridesDto)
  @ValidateNested({ each: true })
  declare optionsOverridesByService?: GenericObject<UpdateAdditionalServiceOptionsOverridesDto>;
}
