import { Controller, Get, Injectable, Query, Req } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod, AccessControlContext } from '@node-c/api-common';
import { type RequestWithLocals } from '@node-c/api-http';
import { RESTAPIEntityController } from '@node-c/api-rest';
import { DomainBaseResult } from '@node-c/core';

import { DataDBCourseRating } from '../../../../data/db/entities/courseRatings/courseRatings.entity.js';
import { DomainCoursePlatformDelegatedCourseRatingsService } from '../../../../domain/coursePlatformDelegated/services/courseRatings/courseRatings.service.js';

import { APICoursePlatformDelegatedCourseRatingsCountDto } from './dto/count.dto.js';
import { APICoursePlatformDelegatedCourseRatingsCreateDto } from './dto/create.dto.js';
import { APICoursePlatformDelegatedCourseRatingsUpdateDto } from './dto/update.dto.js';

@AccessControlContext('CoursePlatformCourseRatingsEntityController')
@Injectable()
@Controller('courseRatings')
export class APICoursePlatformDelegatedCourseRatingsEntityController extends RESTAPIEntityController<
  DataDBCourseRating,
  DomainCoursePlatformDelegatedCourseRatingsService
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedCourseRatingsService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      {
        ...RESTAPIEntityController.getDefaultDtos<DataDBCourseRating>(),
        create: APICoursePlatformDelegatedCourseRatingsCreateDto,
        update: APICoursePlatformDelegatedCourseRatingsUpdateDto
      },
      reflector,
      [
        APIEntityMethod.Create,
        APIEntityMethod.Delete,
        APIEntityMethod.Find,
        APIEntityMethod.Update
      ]
    );
  }

  @Get('count')
  async count(
    @Query() query: APICoursePlatformDelegatedCourseRatingsCountDto,
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainBaseResult<number>> {
    return await this.domainEntityService.count(
      query,
      this.getPrivateOptions(req)
    );
  }
}
