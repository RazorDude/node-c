import { DataDefaultData, GenericObject } from '@node-c/core';
import { RDBEntityService } from '@node-c/data-rdb';

import { ClickHouseDBEntitySchema } from '../repository/clickhouse.repository.definitions.js';
import { ClickHouseDBRepository } from '../repository/clickhouse.repository.js';

export class ClickHouseDBEntityService<
  Entity extends GenericObject,
  Data extends DataDefaultData<Entity> = DataDefaultData<Entity>
> extends RDBEntityService<Entity, Data> {
  constructor(
    protected repository: ClickHouseDBRepository<Entity>,
    protected schema: ClickHouseDBEntitySchema<Entity>
  ) {
    super(repository, schema);
  }
}
