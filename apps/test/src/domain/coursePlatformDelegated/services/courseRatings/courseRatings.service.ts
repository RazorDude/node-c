import { Injectable } from '@nestjs/common';

import {
  DomainBasePrivateOptions,
  DomainBaseResult,
  DomainEntityService
} from '@node-c/core';
import { CountOptions, CountPrivateOptions } from '@node-c/data-rdb';

import { DataDBCourseRating } from '../../../../data/db/entities/courseRatings/courseRatings.entity.js';
import { DataDBCourseRatingsService } from '../../../../data/db/entities/courseRatings/courseRatings.service.js';

@Injectable()
export class DomainCoursePlatformDelegatedCourseRatingsService extends DomainEntityService<
  DataDBCourseRating,
  DataDBCourseRatingsService
> {
  constructor(dataEntityService: DataDBCourseRatingsService) {
    super(dataEntityService);
  }

  async count(
    options: CountOptions,
    privateOptions?: CountPrivateOptions & DomainBasePrivateOptions
  ): Promise<DomainBaseResult<number>> {
    return {
      result: await this.dataEntityService.count(options, privateOptions)
    };
  }
}
