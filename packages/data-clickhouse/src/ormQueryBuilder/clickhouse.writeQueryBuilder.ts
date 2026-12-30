import { GenericObject } from '@node-c/core';
import {
  OrmDeleteQueryBuilder,
  OrmDeleteQueryBuilderDeleteResult
} from '@node-c/data-rdb';

import { ClickHouseBaseQueryBuilder } from './clickhouse.baseQueryBuilder.js';

export abstract class ClickHouseWriteQueryBuilder<
  Entity extends GenericObject<unknown>
>
  extends ClickHouseBaseQueryBuilder<Entity>
  implements OrmDeleteQueryBuilder<Entity>
{
  async execute(): Promise<OrmDeleteQueryBuilderDeleteResult> {
    const {
      connection,
      queryParams,
      queryParamValues,
      schema: {
        options: { tableName }
      }
    } = this;
    // the lightweight writes resolve only the column names without the table name
    const whereClause = this.whereClause.replaceAll(`\`${tableName}\`.`, '');
    // the summary of a lightweight update reports 0 written rows, so the rows are counted before the write
    const countResult = await connection.query<{
      data: { 'count()': string }[];
    }>(`select count() from \`${tableName}\` ${whereClause}`, queryParams);
    const raw = await connection.command(
      `${this.getWriteCommand()} ${whereClause}`,
      queryParamValues
    );
    return {
      affected: Number.parseInt(countResult.data[0]['count()'], 10),
      raw
    };
  }

  protected abstract getWriteCommand(): string;
}
