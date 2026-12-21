import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import {
  DataDBCourseType,
  DataDBCourseTypeEntitySchema
} from './courseTypes.entity.js';

@Injectable()
export class DataDBCourseTypesService extends TypeORMDBEntityService<DataDBCourseType> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBCourseType>
  ) {
    super(repository, DataDBCourseTypeEntitySchema);
  }
}
