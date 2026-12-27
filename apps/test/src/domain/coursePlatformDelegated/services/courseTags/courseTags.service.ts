import { Injectable } from '@nestjs/common';

import { DomainEntityService } from '@node-c/core';

import { DataDBPostgresCourseTag } from '../../../../data/dbPostgres/entities/courseTags/courseTags.entity.js';
import { DataDBPostgresCourseTagsService } from '../../../../data/dbPostgres/entities/courseTags/courseTags.service.js';

@Injectable()
export class DomainCoursePlatformDelegatedCourseTagsService extends DomainEntityService<
  DataDBPostgresCourseTag,
  DataDBPostgresCourseTagsService
> {
  constructor(dataEntityService: DataDBPostgresCourseTagsService) {
    super(dataEntityService);
  }
}
