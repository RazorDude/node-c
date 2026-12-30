import { ApplicationError, GenericObject } from '@node-c/core';
import { OrmBaseQueryBuilder } from '@node-c/data-rdb';

import { ClickHouseConnectionService } from '../connectionModule/clickhouse.connection.service.js';
import { ClickHouseDBEntitySchema } from '../repository/clickhouse.repository.definitions.js';

export abstract class ClickHouseBaseQueryBuilder<
  Entity extends GenericObject<unknown>
> implements OrmBaseQueryBuilder<Entity> {
  protected static readonly PARAM_NAME_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;

  protected deletedColumn?: string;
  // the values are sent separately from the query, as query_params, so that they are escaped by the ClickHouse client
  protected queryParams: { field: string; value: unknown }[] = [];
  protected queryParamValues: GenericObject<unknown> = {};
  protected whereClause = '';

  constructor(
    protected connection: ClickHouseConnectionService,
    protected schema: ClickHouseDBEntitySchema<Entity>
  ) {
    const {
      options: { columns }
    } = schema;
    for (const columnName in columns) {
      if (columns[columnName].deleteDate) {
        this.deletedColumn = columnName;
        break;
      }
    }
  }

  andWhere(query: string, params?: GenericObject<unknown>): this {
    this.whereClause += ` and (${this.parseWhereClause(query, params)})`;
    return this;
  }

  orWhere(query: string, params?: GenericObject<unknown>): this {
    this.whereClause += ` or (${this.parseWhereClause(query, params)})`;
    return this;
  }

  protected parseWhereClause(
    query: string,
    params?: GenericObject<unknown>
  ): string {
    const { queryParamValues } = this;
    let queryWithPlaceholders = `${query.replace(/[';]/g, '')}`;
    if (params) {
      for (const paramName in params) {
        const value = params[paramName];
        if (typeof value === 'undefined') {
          continue;
        }
        // the name is used both in the query and in a regular expression below, so it must be a plain identifier
        if (!ClickHouseBaseQueryBuilder.PARAM_NAME_REGEX.test(paramName)) {
          throw new ApplicationError(
            `Method ${this.constructor.name}.where received an invalid parameter name: ${paramName}.`
          );
        }
        let paramType: string;
        if (typeof value === 'string') {
          paramType = 'String';
        } else if (typeof value === 'boolean') {
          paramType = 'Bool';
        } else if (typeof value === 'bigint') {
          paramType = 'Int64';
        } else if (typeof value === 'number') {
          paramType = Number.isInteger(value) ? 'Int64' : 'Float64';
        } else if (value instanceof Date) {
          // ClickHouse doesn't convert a DateTime64 parameter to a DateTime column in an IN list, so whole seconds are sent as DateTime
          paramType =
            value.getUTCMilliseconds() === 0 ? 'DateTime' : 'DateTime64(3)';
        } else {
          throw new ApplicationError(
            `Method ${this.constructor.name}.where received an unsupported value type for parameter ${paramName}.`
          );
        }
        if (Object.hasOwn(queryParamValues, paramName)) {
          if (queryParamValues[paramName] !== value) {
            throw new ApplicationError(
              `Method ${this.constructor.name}.where received a different value for the already used parameter ${paramName}.`
            );
          }
        } else {
          queryParamValues[paramName] = value;
          this.queryParams.push({ field: paramName, value });
        }
        // the lookahead prevents :name_1 from matching the start of :name_10
        queryWithPlaceholders = queryWithPlaceholders.replace(
          new RegExp(`:${paramName}(?![A-Za-z0-9_])`, 'g'),
          `{${paramName}:${paramType}}`
        );
      }
    }
    return queryWithPlaceholders;
  }

  where(query: string, params?: GenericObject<unknown>): this {
    this.whereClause += `where (${this.parseWhereClause(query, params)})`;
    return this;
  }
}
