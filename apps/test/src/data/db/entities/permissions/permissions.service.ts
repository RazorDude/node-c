import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import {
  DataDBPermission,
  DataDBPermissionEntitySchema
} from './permissions.entity.js';

@Injectable()
export class DataDBPermissionsService extends TypeORMDBEntityService<DataDBPermission> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBPermission>
  ) {
    super(repository, DataDBPermissionEntitySchema);
  }
}
