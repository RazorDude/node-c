import { GenericObject } from '@node-c/core';
import {
  type ClickHouseDBEntitySchema,
  ClickHouseDBEntitySchemaColumnType
} from '@node-c/data-clickhouse';

export interface DataAuditUserLoginLog extends GenericObject {
  datetime: string;
  deletedAt?: string | null;
  durationInSeconds: number;
  mfaUsed?: boolean;
  requestId?: string;
  userId: number;
}

export const DataAuditUserLoginLogEntitySchema: ClickHouseDBEntitySchema<DataAuditUserLoginLog> =
  {
    options: {
      columns: {
        datetime: {
          createDate: true,
          type: ClickHouseDBEntitySchemaColumnType.DateTime
        },
        deletedAt: {
          deleteDate: true,
          nullable: true,
          type: ClickHouseDBEntitySchemaColumnType.DateTime
        },
        durationInSeconds: { type: ClickHouseDBEntitySchemaColumnType.Double },
        mfaUsed: { type: ClickHouseDBEntitySchemaColumnType.Boolean },
        requestId: {
          nullable: true,
          type: ClickHouseDBEntitySchemaColumnType.Varchar
        },
        userId: { type: ClickHouseDBEntitySchemaColumnType.BigInteger }
      },
      tableName: 'userLoginLogs',
      name: 'userLoginLog'
    }
  };
