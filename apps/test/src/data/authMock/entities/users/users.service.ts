import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import {
  DataAuthMockUser,
  DataAuthMockUserEntitySchema
} from './users.entity.js';

@Injectable()
export class DataAuthMockUsersService extends TypeORMDBEntityService<DataAuthMockUser> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataAuthMockUser>
  ) {
    super(repository, DataAuthMockUserEntitySchema);
  }
}
