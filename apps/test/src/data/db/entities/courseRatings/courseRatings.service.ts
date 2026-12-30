import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import {
  DataDBCourseRating,
  DataDBCourseRatingEntitySchema
} from './courseRatings.entity.js';

@Injectable()
export class DataDBCourseRatingsService extends TypeORMDBEntityService<DataDBCourseRating> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBCourseRating>
  ) {
    super(repository, DataDBCourseRatingEntitySchema);
  }
}
