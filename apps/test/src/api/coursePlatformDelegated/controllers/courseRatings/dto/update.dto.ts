import { UpdateDto } from '@node-c/api-common';

import { Type } from 'class-transformer';
import {
  IsDefined,
  IsInt,
  IsObject,
  Max,
  Min,
  ValidateNested
} from 'class-validator';

import { Constants } from '../../../../../common/definitions/common.constants.js';
import { DataDBCourseRating } from '../../../../../data/db/entities/courseRatings/courseRatings.entity.js';

export class APICoursePlatformDelegatedCourseRatingsUpdateDataDto {
  @IsDefined()
  @IsInt()
  @Max(Constants.API_COURSE_PLATFORM_DELEGATED_COURSE_RATING_MAX)
  @Min(Constants.API_COURSE_PLATFORM_DELEGATED_COURSE_RATING_MIN)
  declare rating: number;
}

export class APICoursePlatformDelegatedCourseRatingsUpdateDto extends UpdateDto<DataDBCourseRating> {
  @IsDefined()
  @IsObject()
  @Type(() => APICoursePlatformDelegatedCourseRatingsUpdateDataDto)
  @ValidateNested()
  declare data: APICoursePlatformDelegatedCourseRatingsUpdateDataDto;
}
