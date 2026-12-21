import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import {
  DataDBUserAccountStatus,
  DataDBUserAccountStatusEntitySchema
} from './userAccountStatuses.entity.js';

@Injectable()
export class DataDBUserAccountStatusesService extends TypeORMDBEntityService<DataDBUserAccountStatus> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBUserAccountStatus>
  ) {
    super(repository, DataDBUserAccountStatusEntitySchema);
  }
}
