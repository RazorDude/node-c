import { GenericObject } from '@node-c/core';

import { ClickHouseWriteQueryBuilder } from './clickhouse.writeQueryBuilder.js';

export class ClickHouseSoftDeleteQueryBuilder<
  Entity extends GenericObject<unknown>
> extends ClickHouseWriteQueryBuilder<Entity> {
  protected getWriteCommand(): string {
    return `update \`${this.schema.options.tableName}\` set \`${this.deletedColumn}\` = now()`;
  }
}
