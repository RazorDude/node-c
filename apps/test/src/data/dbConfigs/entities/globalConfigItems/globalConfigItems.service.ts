import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import {
  DataDBConfigsGlobalConfigItem,
  DataDBConfigsGlobalConfigItemEntitySchema
} from './globalConfigItems.entity.js';

@Injectable()
export class DataDBConfigsGlobalConfigItemsService extends TypeORMDBEntityService<DataDBConfigsGlobalConfigItem> {
  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBConfigsGlobalConfigItem>
  ) {
    super(repository, DataDBConfigsGlobalConfigItemEntitySchema);
  }
}
