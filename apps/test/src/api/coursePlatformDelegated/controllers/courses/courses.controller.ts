import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  AccessControlContext,
  DefaultDtos,
  FindOneWithSaveAddtionalOptionsDto,
  FindWithSaveAddtionalOptionsDto
} from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { DataDBCourse } from '../../../../data/db/entities/courses/courses.entity.js';
import { DomainCoursePlatformDelegatedCoursesService } from '../../../../domain/coursePlatformDelegated/services/courses/courses.service.js';

@AccessControlContext('CoursePlatformCoursesEntityController')
@Injectable()
@Controller('courses')
export class APICoursePlatformDelegatedCoursesEntityController extends RESTAPIEntityController<
  DataDBCourse,
  DomainCoursePlatformDelegatedCoursesService,
  Omit<DefaultDtos<DataDBCourse>, 'Find' | 'FindOne'> & {
    Find: FindWithSaveAddtionalOptionsDto;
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
        find: FindWithSaveAddtionalOptionsDto,
        findOne: FindOneWithSaveAddtionalOptionsDto
      },
      reflector
    );
  }
}
