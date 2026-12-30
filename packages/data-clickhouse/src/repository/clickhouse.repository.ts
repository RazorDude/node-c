import * as crypto from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import { GenericObject } from '@node-c/core';
import {
  Constants as RDBConstants,
  type RDBRepository
} from '@node-c/data-rdb';

import { ClickHouseConnectionService } from '../connectionModule/clickhouse.connection.service.js';
import { ClickHouseSelectQueryBuilder } from '../ormQueryBuilder/clickhouse.selectQueryBuilder.js';

import * as ClickhouseRepositoryDefinitions from './clickhouse.repository.definitions.js';

@Injectable()
export class ClickHouseDBRepository<
  Entity extends GenericObject<unknown>
> implements RDBRepository<Entity> {
  protected static readonly DATETIME_FRACTION_REGEX = /\.\d+Z$/u;
  protected static readonly ISO_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T/u;

  readonly metadata: { name: string; tableName: string };
  readonly primaryKeys: string[];
  readonly target: string;
  protected readonly uuidGenerators: Partial<
    Record<
      ClickhouseRepositoryDefinitions.ClickHouseDBEntitySchemaColumnType,
      () => string
    >
  > = {
    [ClickhouseRepositoryDefinitions.ClickHouseDBEntitySchemaColumnType.UUIDV4]:
      crypto.randomUUID,
    [ClickhouseRepositoryDefinitions.ClickHouseDBEntitySchemaColumnType.UUIDV7]:
      crypto.randomUUIDv7
  };

  constructor(
    @Inject(RDBConstants.RDB_REPOSITORY_ENTITY_CLASS)
    protected entitySchema: ClickhouseRepositoryDefinitions.ClickHouseDBEntitySchema<Entity>,
    @Inject(ClickHouseConnectionService)
    protected connection: ClickHouseConnectionService
  ) {
    const {
      options: { columns, name, tableName }
    } = entitySchema;
    const primaryKeys: string[] = [];
    this.metadata = { name, tableName };
    this.target = name;
    for (const columnName in columns) {
      if (columns[columnName]?.primary) {
        primaryKeys.push(columnName);
      }
    }
    this.primaryKeys = primaryKeys;
  }

  createQueryBuilder(
    _entityName: string,
    _queryRunner?: unknown
  ): ClickHouseSelectQueryBuilder<Entity> {
    return new ClickHouseSelectQueryBuilder(this.connection, this.entitySchema);
  }

  query<ReturnData = unknown>(
    query: string,
    params?: { field: string; value: unknown }[]
  ): Promise<ReturnData> {
    return this.connection.query<ReturnData>(query, params);
  }

  async save(
    data: Partial<Entity> | Partial<Entity[]>,
    _options?: unknown
  ): Promise<GenericObject<unknown> | GenericObject<unknown>[]> {
    const {
      options: { columns }
    } = this.entitySchema;
    const dataItems = (Array.isArray(data) ? data : [data]) as Entity[];
    const now = new Date();
    const itemsToInsert: GenericObject<unknown>[] = [];
    for (const dataItem of dataItems) {
      const itemToInsert: GenericObject<unknown> = { ...dataItem };
      for (const columnName in columns) {
        const { createDate, generated, type } = columns[columnName];
        let value = itemToInsert[columnName];
        const generateUUID = type && this.uuidGenerators[type];
        if (generateUUID) {
          if (typeof value === 'undefined' && generated) {
            itemToInsert[columnName] = generateUUID();
          }
          continue;
        }
        if (
          type !==
          ClickhouseRepositoryDefinitions.ClickHouseDBEntitySchemaColumnType
            .DateTime
        ) {
          continue;
        }
        if (typeof value === 'undefined' && createDate) {
          value = now;
        } else if (
          typeof value === 'string' &&
          ClickHouseDBRepository.ISO_DATETIME_REGEX.test(value)
        ) {
          value = new Date(value);
        }
        if (value instanceof Date) {
          // ClickHouse's DateTime columns take "YYYY-MM-DD hh:mm:ss", without the fraction and the time zone of an ISO string
          itemToInsert[columnName] = value
            .toISOString()
            .replace('T', ' ')
            .replace(ClickHouseDBRepository.DATETIME_FRACTION_REGEX, '');
        }
      }
      itemsToInsert.push(itemToInsert);
    }
    await this.connection.insert(this.metadata.tableName, itemsToInsert);
    // the insert returns only a query summary, so the saved data is returned, like the save of TypeORM does
    return Array.isArray(data) ? itemsToInsert : itemsToInsert[0];
  }
}
