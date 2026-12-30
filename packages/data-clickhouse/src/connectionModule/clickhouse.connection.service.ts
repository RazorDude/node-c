import { ClickHouseClient, type CommandResult } from '@clickhouse/client';
import { Inject, Injectable } from '@nestjs/common';

import { Constants } from '../common/definitions/common.constants.js';

@Injectable()
export class ClickHouseConnectionService {
  constructor(
    @Inject(Constants.CLICKHOUSE_CLIENT)
    protected client: ClickHouseClient
  ) {}

  command(
    query: string,
    params?: Record<string, unknown>
  ): Promise<CommandResult> {
    return this.client.command({ query, query_params: params });
  }

  insert(tableName: string, data: Record<string, unknown>[]): Promise<unknown> {
    return this.client.insert({
      format: 'JSONEachRow',
      table: tableName,
      values: data
    });
  }

  async query<ReturnData = unknown>(
    query: string,
    params?: { field: string; value: unknown }[]
  ): Promise<ReturnData> {
    let queryParams: Record<string, unknown> | undefined;
    if (params?.length) {
      queryParams = {};
      params.forEach((item) => {
        queryParams![item.field] = item.value;
      });
    }
    const results = await this.client.query({
      format: 'JSON',
      query,
      query_params: queryParams
    });
    const jsonData = await results.json();
    return jsonData as ReturnData;
  }
}
