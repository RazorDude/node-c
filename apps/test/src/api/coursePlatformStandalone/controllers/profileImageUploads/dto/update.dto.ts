import { UpdateDto } from '@node-c/api-common';

import { Type } from 'class-transformer';
import { IsDefined, IsEnum, IsObject, ValidateNested } from 'class-validator';

import { DataCacheStandaloneProfileImageUploadStatus } from '../../../../../data/cacheStandalone/entities/profileImageUploads/profileImageUploads.definitions.js';
import { DataCacheStandaloneProfileImageUpload } from '../../../../../data/cacheStandalone/entities/profileImageUploads/profileImageUploads.entity.js';

export class APICoursePlatformStandaloneProfileImageUploadsUpdateDataDto {
  @IsDefined()
  @IsEnum(DataCacheStandaloneProfileImageUploadStatus)
  status: DataCacheStandaloneProfileImageUploadStatus;
}

export class APICoursePlatformStandaloneProfileImageUploadsUpdateDto extends UpdateDto<DataCacheStandaloneProfileImageUpload> {
  @IsDefined()
  @IsObject()
  @Type(() => APICoursePlatformStandaloneProfileImageUploadsUpdateDataDto)
  @ValidateNested()
  declare data: APICoursePlatformStandaloneProfileImageUploadsUpdateDataDto;
}
