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

import { ClickHouseConnectionService } from '../connectionModule/clickhouse.connection.service.js';
import { ClickHouseDBEntitySchema } from '../repository/clickhouse.repository.definitions.js';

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
  protected selectedColumns: Record<string, boolean>;
  protected withDeletedEnabled = false;

  constructor(
    connection: ClickHouseConnectionService,
    schema: ClickHouseDBEntitySchema<Entity>
  ) {
    super(connection, schema);
    const {
      options: { columns }
    } = schema;
    const selectedColumns: Record<string, boolean> = {};
    for (const columnName in columns) {
      if (columns[columnName].select !== false) {
        selectedColumns[columnName] = true;
      }
    }
    this.selectedColumns = selectedColumns;
  }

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

  addSelect(selection: string[]): ClickHouseSelectQueryBuilder<Entity> {
    const { selectedColumns } = this;
    for (const field of selection) {
      const columnName = this.parseColumnName(field);
      if (!columnName) {
        throw new ApplicationError(
          `Method ClickHouseSelectQueryBuilder.select received an invalid field: ${field}.`
        );
      }
      selectedColumns[columnName] = true;
    }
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
      `select ${this.getSelectClause()} from \`${tableName}\` as \`${name}\` ` +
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
      `select ${this.getSelectClause()} from \`${tableName}\` as \`${name}\` ` +
        `${this.addDeletedToWhereClause()} ${orderByClause} limit 1`,
      this.queryParams
    );
    return result.data[0] ?? null;
  }

  protected getSelectClause(): string {
    const { selectedColumns } = this;
    const quotedColumnNames: string[] = [];
    for (const columnName in selectedColumns) {
      quotedColumnNames.push(`\`${columnName}\``);
    }
    return quotedColumnNames.join(', ');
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

  // the column name goes into the SQL text, because ClickHouse takes only values as query params
  protected parseColumnName(field: string): string | undefined {
    const {
      options: { columns, name }
    } = this.schema;
    const fieldData = field.split('.');
    let columnName: string | undefined;
    if (fieldData.length === 1) {
      columnName = fieldData[0];
    } else if (fieldData.length === 2 && fieldData[0] === name) {
      columnName = fieldData[1];
    }
    return columnName && Object.hasOwn(columns, columnName)
      ? columnName
      : undefined;
  }

  protected parseOrderByClause(field: string, direction: string): string {
    const columnName = this.parseColumnName(field);
    if (!columnName) {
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
    return `\`${this.schema.options.name}\`.\`${columnName}\` ${direction}`;
  }

  select(selection: string[]): ClickHouseSelectQueryBuilder<Entity> {
    this.selectedColumns = {};
    return this.addSelect(selection);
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
