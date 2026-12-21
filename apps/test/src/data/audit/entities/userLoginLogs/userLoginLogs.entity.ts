import { GenericObject } from '@node-c/core';
import {
  type ClickHouseDBEntitySchema,
  ClickHouseDBEntitySchemaColumnType
} from '@node-c/data-clickhouse';

export interface DataAuditUserLoginLog extends GenericObject {
  datetime: string;
  userId: number;
}

export const DataAuditUserLoginLogEntitySchema: ClickHouseDBEntitySchema<DataAuditUserLoginLog> =
  {
    options: {
      columns: {
        datetime: {
          isCreationDate: true,
          type: ClickHouseDBEntitySchemaColumnType.DateTime
        },
        userId: { type: ClickHouseDBEntitySchemaColumnType.BigInteger }
      },
      tableName: 'userLoginLogs',
      name: 'userLoginLog'
    }
  };
