import { GenericObjectClass } from '@node-c/core';

import { Type } from 'class-transformer';
import {
  IsDefined,
  IsNotEmpty,
  IsObject,
  IsString,
  ValidateNested
} from 'class-validator';

export class APICoursePlatformMembersMembersAuthenticateAuthDto extends GenericObjectClass {
  @IsDefined()
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class APICoursePlatformMembersMembersAuthenticateFiltersDto extends GenericObjectClass {
  @IsDefined()
  @IsString()
  @IsNotEmpty()
  email: string;
}

export class APICoursePlatformMembersMembersAuthenticateDto {
  @IsDefined()
  @IsObject()
  @Type(() => APICoursePlatformMembersMembersAuthenticateAuthDto)
  @ValidateNested()
  auth: APICoursePlatformMembersMembersAuthenticateAuthDto;

  @IsDefined()
  @IsObject()
  @Type(() => APICoursePlatformMembersMembersAuthenticateFiltersDto)
  @ValidateNested()
  filters: APICoursePlatformMembersMembersAuthenticateFiltersDto;
}
