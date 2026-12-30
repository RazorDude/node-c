import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  AccessControlContext,
  DefaultDtos,
  FindOneWithSaveAddtionalOptionsDto
} from '@node-c/api-common';
import { type RequestWithLocals } from '@node-c/api-http';
import { RESTAPIEntityController } from '@node-c/api-rest';
import { type DomainFindPrivateOptions } from '@node-c/core';

import { DataDBCourse } from '../../../../data/db/entities/courses/courses.entity.js';
import { DomainCoursePlatformDelegatedCoursesService } from '../../../../domain/coursePlatformDelegated/services/courses/courses.service.js';

import { APICoursePlatformDelegatedCoursesFindDto } from './dto/find.dto.js';

@AccessControlContext('CoursePlatformCoursesEntityController')
@Injectable()
@Controller('courses')
export class APICoursePlatformDelegatedCoursesEntityController extends RESTAPIEntityController<
  DataDBCourse,
  DomainCoursePlatformDelegatedCoursesService,
  Omit<DefaultDtos<DataDBCourse>, 'Find' | 'FindOne'> & {
    Find: APICoursePlatformDelegatedCoursesFindDto;
    FindOne: FindOneWithSaveAddtionalOptionsDto;
  }
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedCoursesService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      {
        ...RESTAPIEntityController.getDefaultDtos<DataDBCourse>(),
        find: APICoursePlatformDelegatedCoursesFindDto,
        findOne: FindOneWithSaveAddtionalOptionsDto
      },
      reflector
    );
  }

  protected getPrivateOptions(
    req: RequestWithLocals<unknown>
  ): DomainFindPrivateOptions {
    return {
      ...super.getPrivateOptions(req),
      withDeleted: req.query.withDeleted === 'true'
    };
  }
}
