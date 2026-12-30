import { GenericObject } from '@node-c/core';

import { ClickHouseWriteQueryBuilder } from './clickhouse.writeQueryBuilder.js';

export class ClickHouseDeleteQueryBuilder<
  Entity extends GenericObject<unknown>
> extends ClickHouseWriteQueryBuilder<Entity> {
  protected getWriteCommand(): string {
    return `delete from \`${this.schema.options.tableName}\``;
  }
}
