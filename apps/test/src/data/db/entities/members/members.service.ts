import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import { DataDBMember, DataDBMemberEntitySchema } from './members.entity.js';

@Injectable()
export class DataDBMembersService extends TypeORMDBEntityService<DataDBMember> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBMember>
  ) {
    super(repository, DataDBMemberEntitySchema);
  }
}
