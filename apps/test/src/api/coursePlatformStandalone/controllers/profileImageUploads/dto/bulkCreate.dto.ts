import { BulkCreateDto, UploadFileDto } from '@node-c/api-common';

import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsDefined,
  ValidateNested
} from 'class-validator';

import { DataCacheStandaloneProfileImageUpload } from '../../../../../data/cacheStandalone/entities/profileImageUploads/profileImageUploads.entity.js';

export class APICoursePlatformStandaloneProfileImageUploadsBulkCreateItemDto extends UploadFileDto {
  @IsDefined()
  userId: number | string;
}

export class APICoursePlatformStandaloneProfileImageUploadsBulkCreateDto extends BulkCreateDto<DataCacheStandaloneProfileImageUpload> {
  @ArrayNotEmpty()
  @IsArray()
  @IsDefined()
  @Type(() => APICoursePlatformStandaloneProfileImageUploadsBulkCreateItemDto)
  @ValidateNested({ each: true })
  declare data: APICoursePlatformStandaloneProfileImageUploadsBulkCreateItemDto[];
}
