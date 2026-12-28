import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod, AccessControlContext } from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { DataDBCourseTag } from '../../../../data/db/entities/courseTags/courseTags.entity.js';
import { DomainCoursePlatformDelegatedCourseTagsService } from '../../../../domain/coursePlatformDelegated/services/courseTags/courseTags.service.js';

@AccessControlContext('CoursePlatformCourseTagsEntityController')
@Injectable()
@Controller('courseTags')
export class APICoursePlatformDelegatedCourseTagsEntityController extends RESTAPIEntityController<
  DataDBCourseTag,
  DomainCoursePlatformDelegatedCourseTagsService
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedCourseTagsService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataDBCourseTag>(),
      reflector,
      [
        APIEntityMethod.Create,
        APIEntityMethod.Delete,
        APIEntityMethod.Find,
        APIEntityMethod.FindOne,
        APIEntityMethod.Update
      ]
    );
  }
}
