import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import { DataDBRole, DataDBRoleEntitySchema } from './roles.entity.js';

@Injectable()
export class DataDBRolesService extends TypeORMDBEntityService<DataDBRole> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBRole>
  ) {
    super(repository, DataDBRoleEntitySchema);
  }
}
