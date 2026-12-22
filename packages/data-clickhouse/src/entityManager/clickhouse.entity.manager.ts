import { Inject, Injectable } from '@nestjs/common';

import { GenericObject } from '@node-c/core';
import {
  Constants as RDBConstants,
  type RDBEntityManager,
  type RDBRepository
} from '@node-c/data-rdb';

import { ClickHouseConnectionService } from '../connectionModule/clickhouse.connection.service.js';

@Injectable()
export class ClickHouseEntityManager implements RDBEntityManager {
  constructor(
    @Inject(ClickHouseConnectionService)
    protected connection: ClickHouseConnectionService,
    @Inject(RDBConstants.RDB_ENTITY_REPOSITORY)
    protected repository: RDBRepository<GenericObject<unknown>>
  ) {}

  getRepository<Entity extends GenericObject<unknown>>(
    _target: string
  ): RDBRepository<Entity> {
    return this.repository as RDBRepository<Entity>;
  }

  query<ReturnData = unknown>(
    query: string,
    params?: { field: string; value: unknown }[]
  ): Promise<ReturnData> {
    return this.connection.query<ReturnData>(query, params);
  }

  save<Entity extends GenericObject<unknown> = GenericObject<unknown>>(
    _target: unknown,
    data: Partial<Entity> | Partial<Entity[]>,
    options?: unknown
  ): Promise<unknown> {
    return this.repository.save(data, options);
  }

  // ClickHouse has no transactions, so the callback runs with the manager itself
  transaction<Result>(
    callback: (_em: ClickHouseEntityManager) => Promise<Result>
  ): Promise<Result> {
    return callback(this);
  }
}
