import { DataDefaultData, GenericObject } from '@node-c/core';
import { RDBEntityService } from '@node-c/data-rdb';

import { ClickHouseEntityManager } from '../entityManager/clickhouse.entity.manager.js';
import { ClickHouseDBEntitySchema } from '../repository/clickhouse.repository.definitions.js';
import { ClickHouseDBRepository } from '../repository/clickhouse.repository.js';

export class ClickHouseDBEntityService<
  Entity extends GenericObject,
  Data extends DataDefaultData<Entity> = DataDefaultData<Entity>
> extends RDBEntityService<Entity, Data> {
  declare protected entityManager: ClickHouseEntityManager;

  constructor(
    protected repository: ClickHouseDBRepository<Entity>,
    protected schema: ClickHouseDBEntitySchema<Entity>
  ) {
    super(repository, schema);
  }

  // the errors of the ClickHouse client don't have codes that map onto client errors
  protected processDBError(e: unknown): unknown {
    return e;
  }
}
