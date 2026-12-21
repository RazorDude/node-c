import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import { DataDBTask, DataDBTaskEntitySchema } from './tasks.entity.js';

@Injectable()
export class DataDBTasksService extends TypeORMDBEntityService<DataDBTask> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBTask>
  ) {
    super(repository, DataDBTaskEntitySchema);
  }
}
