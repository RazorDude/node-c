import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod, AccessControlContext } from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { DataCacheClusterUserCourseProgress } from '../../../../data/cacheCluster/entities/userCourseProgress/userCourseProgress.entity.js';
import { DomainCoursePlatformDelegatedUserCourseProgressService } from '../../../../domain/coursePlatformDelegated/services/userCourseProgress/userCourseProgress.service.js';

@AccessControlContext('CoursePlatformUserCourseProgressEntityController')
@Injectable()
@Controller('userCourseProgress')
export class APICoursePlatformDelegatedUserCourseProgressEntityController extends RESTAPIEntityController<
  DataCacheClusterUserCourseProgress,
  DomainCoursePlatformDelegatedUserCourseProgressService
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedUserCourseProgressService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataCacheClusterUserCourseProgress>(),
      reflector,
      [APIEntityMethod.BulkCreate, APIEntityMethod.Find]
    );
  }
}
