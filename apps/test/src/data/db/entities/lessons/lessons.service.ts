import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import { DataDBLesson, DataDBLessonEntitySchema } from './lessons.entity.js';

@Injectable()
export class DataDBLessonsService extends TypeORMDBEntityService<DataDBLesson> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBLesson>
  ) {
    super(repository, DataDBLessonEntitySchema);
  }
}
