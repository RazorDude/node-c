import {
  ApplicationError,
  DataOrderByDirection,
  GenericObject
} from '@node-c/core';
import {
  OrmDeleteQueryBuilder,
  OrmSelectQueryBuilder,
  OrmUpdateQueryBuilder
} from '@node-c/data-rdb';

import { ClickHouseBaseQueryBuilder } from './clickhouse.baseQueryBuilder.js';
import { ClickHouseDeleteQueryBuilder } from './clickhouse.deleteQueryBuilder.js';
import { ClickHouseSoftDeleteQueryBuilder } from './clickhouse.softDeleteQueryBuilder.js';

export class ClickHouseSelectQueryBuilder<Entity extends GenericObject<unknown>>
  extends ClickHouseBaseQueryBuilder<Entity>
  implements OrmSelectQueryBuilder<Entity>
{
  protected limitClause = '';
  protected offsetClause = '';
  protected orderByClause = '';
  protected withDeletedEnabled = false;

  protected addDeletedToWhereClause(): string {
    const { deletedColumn, whereClause, withDeletedEnabled } = this;
    if (withDeletedEnabled === true || !deletedColumn) {
      return whereClause;
    }
    return whereClause
      ? `${whereClause.replace('where ', 'where (')}) and \`${deletedColumn}\` is null`
      : `where \`${deletedColumn}\` is null`;
  }

  addOrderBy(
    field: string,
    direction: DataOrderByDirection
  ): ClickHouseSelectQueryBuilder<Entity> {
    this.orderByClause += `, ${this.parseOrderByClause(field, direction)}`;
    return this;
  }

  delete(): OrmDeleteQueryBuilder<Entity> {
    return new ClickHouseDeleteQueryBuilder(this.connection, this.schema);
  }

  async getCount(): Promise<number> {
    const {
      limitClause,
      offsetClause,
      orderByClause,
      schema: {
        options: { name, tableName }
      }
    } = this;
    const result = await this.connection.query<{
      data: { 'count()': string }[];
    }>(
      `select count() from \`${tableName}\` as \`${name}\` ` +
        `${this.addDeletedToWhereClause()} ${orderByClause} ${limitClause} ${offsetClause}`,
      this.queryParams
    );
    const count = Number.parseInt(result.data[0]?.['count()'], 10);
    return Number.isNaN(count) ? 0 : count;
  }

  async getMany(): Promise<Entity[]> {
    const {
      limitClause,
      offsetClause,
      orderByClause,
      schema: {
        options: { name, tableName }
      }
    } = this;
    const result = await this.connection.query<{ data: Entity[] }>(
      `select * from \`${tableName}\` as \`${name}\` ` +
        `${this.addDeletedToWhereClause()} ${orderByClause} ${limitClause} ${offsetClause}`,
      this.queryParams
    );
    return result.data;
  }

  async getOne(): Promise<Entity | null> {
    const {
      orderByClause,
      schema: {
        options: { name, tableName }
      }
    } = this;
    const result = await this.connection.query<{ data: Entity[] }>(
      `select * from \`${tableName}\` as \`${name}\` ${this.addDeletedToWhereClause()} ${orderByClause} limit 1`,
      this.queryParams
    );
    return result.data[0] ?? null;
  }

  leftJoinAndSelect(..._args: unknown[]): ClickHouseSelectQueryBuilder<Entity> {
    throw new ApplicationError(
      'Method ClickHouseSelectQueryBuilder.leftJoinAndSelect not implemented.'
    );
  }

  orderBy(
    field: string,
    direction: DataOrderByDirection
  ): ClickHouseSelectQueryBuilder<Entity> {
    this.orderByClause += `order by ${this.parseOrderByClause(field, direction)}`;
    return this;
  }

  protected parseOrderByClause(field: string, direction: string): string {
    const {
      options: { columns, name }
    } = this.schema;
    // identifiers can't be sent as query params, so the field must be one of the schema's columns,
    // optionally prefixed with the entity's alias - e.g. datetime or userLoginLog.datetime
    const fieldData = field.split('.');
    let columnName: string | undefined;
    if (fieldData.length === 1) {
      columnName = fieldData[0];
    } else if (fieldData.length === 2 && fieldData[0] === name) {
      columnName = fieldData[1];
    }
    if (!(columnName && Object.hasOwn(columns, columnName))) {
      throw new ApplicationError(
        `Method ClickHouseSelectQueryBuilder.orderBy received an invalid field: ${field}.`
      );
    }
    if (
      direction !== DataOrderByDirection.Asc &&
      direction !== DataOrderByDirection.Desc
    ) {
      throw new ApplicationError(
        `Method ClickHouseSelectQueryBuilder.orderBy received an invalid direction: ${direction}.`
      );
    }
    return `\`${name}\`.\`${columnName}\` ${direction}`;
  }

  select(_selection: string[]): ClickHouseSelectQueryBuilder<Entity> {
    throw new ApplicationError(
      'Method ClickHouseSelectQueryBuilder.select not implemented.'
    );
  }

  skip(skipCount: number): ClickHouseSelectQueryBuilder<Entity> {
    // we need this to prevent SQL injection, since TS types don't work at runtime;
    // NaN and negative values are numbers too, but they would break the query
    if (!Number.isInteger(skipCount) || skipCount < 0) {
      throw new ApplicationError(
        'Method ClickHouseSelectQueryBuilder.skip expects a non-negative integer input for skipCount.'
      );
    }
    this.offsetClause = `offset ${skipCount}`;
    return this;
  }

  softDelete(): OrmDeleteQueryBuilder<Entity> {
    return new ClickHouseSoftDeleteQueryBuilder(this.connection, this.schema);
  }

  take(takeCount: number): ClickHouseSelectQueryBuilder<Entity> {
    // we need this to prevent SQL injection, since TS types don't work at runtime;
    // NaN and negative values are numbers too, but they would break the query
    if (!Number.isInteger(takeCount) || takeCount < 0) {
      throw new ApplicationError(
        'Method ClickHouseSelectQueryBuilder.take expects a non-negative integer input for takeCount.'
      );
    }
    this.limitClause += `limit ${takeCount}`;
    return this;
  }

  update(): OrmUpdateQueryBuilder<Entity> {
    throw new ApplicationError(
      'Method ClickHouseSelectQueryBuilder.update not implemented.'
    );
  }

  withDeleted(): OrmSelectQueryBuilder<Entity> {
    this.withDeletedEnabled = true;
    return this;
  }
}
