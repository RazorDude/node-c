import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { AccessControlContext } from '@node-c/api-http';
import { RESTAPIEntityController } from '@node-c/api-rest';
import { LoggerService } from '@node-c/core';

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
    logger: LoggerService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataCacheHashmapCourseBookmark>(),
      logger,
      reflector,
      ['bulkCreate', 'create', 'delete', 'find', 'update']
    );
  }
}
