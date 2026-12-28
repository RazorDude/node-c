import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import {
  DataDBCourseTag,
  DataDBCourseTagEntitySchema
} from './courseTags.entity.js';

@Injectable()
export class DataDBCourseTagsService extends TypeORMDBEntityService<DataDBCourseTag> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBCourseTag>
  ) {
    super(repository, DataDBCourseTagEntitySchema);
  }
}
