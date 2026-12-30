import { CreateDto } from '@node-c/api-common';

import { Type } from 'class-transformer';
import {
  IsDefined,
  IsInt,
  IsObject,
  IsOptional,
  Max,
  Min,
  ValidateNested
} from 'class-validator';

import { Constants } from '../../../../../common/definitions/common.constants.js';
import { DataDBCourseRating } from '../../../../../data/db/entities/courseRatings/courseRatings.entity.js';

export class APICoursePlatformDelegatedCourseRatingsCreateDataDto {
  @IsDefined()
  @IsInt()
  declare courseId: number;

  @IsDefined()
  @IsInt()
  @Max(Constants.API_COURSE_PLATFORM_DELEGATED_COURSE_RATING_MAX)
  @Min(Constants.API_COURSE_PLATFORM_DELEGATED_COURSE_RATING_MIN)
  declare rating: number;

  @IsInt()
  @IsOptional()
  declare userId?: number;
}

export class APICoursePlatformDelegatedCourseRatingsCreateDto extends CreateDto<DataDBCourseRating> {
  @IsDefined()
  @IsObject()
  @Type(() => APICoursePlatformDelegatedCourseRatingsCreateDataDto)
  @ValidateNested()
  declare data: APICoursePlatformDelegatedCourseRatingsCreateDataDto;
}
