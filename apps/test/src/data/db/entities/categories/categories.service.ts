import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import {
  DataDBCategory,
  DataDBCategoryEntitySchema
} from './categories.entity.js';

@Injectable()
export class DataDBCategoriesService extends TypeORMDBEntityService<DataDBCategory> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBCategory>
  ) {
    super(repository, DataDBCategoryEntitySchema);
  }
}
