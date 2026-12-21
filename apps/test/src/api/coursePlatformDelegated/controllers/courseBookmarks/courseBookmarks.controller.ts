import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod, AccessControlContext } from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { DataCacheHashmapCourseBookmark } from '../../../../data/cacheHashmap/entities/courseBookmarks/courseBookmarks.entity.js';
import { DomainCoursePlatformDelegatedCourseBookmarksService } from '../../../../domain/coursePlatformDelegated/services/courseBookmarks/courseBookmarks.service.js';

@AccessControlContext('CoursePlatformCourseBookmarksEntityController')
@Injectable()
@Controller('courseBookmarks')
export class APICoursePlatformDelegatedCourseBookmarksEntityController extends RESTAPIEntityController<
  DataCacheHashmapCourseBookmark,
  DomainCoursePlatformDelegatedCourseBookmarksService
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedCourseBookmarksService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataCacheHashmapCourseBookmark>(),
      reflector,
      [
        APIEntityMethod.BulkCreate,
        APIEntityMethod.Create,
        APIEntityMethod.Delete,
        APIEntityMethod.Find,
        APIEntityMethod.Update
      ]
    );
  }
}
