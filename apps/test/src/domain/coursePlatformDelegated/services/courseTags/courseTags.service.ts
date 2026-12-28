import { Injectable } from '@nestjs/common';

import { DomainEntityService } from '@node-c/core';

import { DataDBCourseTag } from '../../../../data/db/entities/courseTags/courseTags.entity.js';
import { DataDBCourseTagsService } from '../../../../data/db/entities/courseTags/courseTags.service.js';

@Injectable()
export class DomainCoursePlatformDelegatedCourseTagsService extends DomainEntityService<
  DataDBCourseTag,
  DataDBCourseTagsService
> {
  constructor(dataEntityService: DataDBCourseTagsService) {
    super(dataEntityService);
  }
}
