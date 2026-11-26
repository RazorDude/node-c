import { GenericObject } from '@node-c/core';
import {
  type ClickHouseDBEntitySchema,
  ClickHouseDBEntitySchemaColumnType
} from '@node-c/data-clickhouse';

export interface DataAuditEntityAuditLog extends GenericObject {
  action: string;
  dataBefore?: object;
  dataAfter: object;
  datetime: string;
  deletedAt?: string | null;
  entityName: string;
  entityPrimaryKeyValue: string;
  entityPrimaryKeysAdditionalData?: object;
  id: string;
  // the domain services don't receive the user that sends the request, so it's only set when it's known
  userId?: number;
}

export const DataAuditEntityAuditLogEntity: ClickHouseDBEntitySchema<DataAuditEntityAuditLog> =
  {
    options: {
      columns: {
        action: { type: ClickHouseDBEntitySchemaColumnType.Varchar },
        dataBefore: { type: ClickHouseDBEntitySchemaColumnType.JSON },
        dataAfter: { type: ClickHouseDBEntitySchemaColumnType.JSON },
        datetime: { type: ClickHouseDBEntitySchemaColumnType.DateTime },
        deletedAt: {
          isDeletionDate: true,
          type: ClickHouseDBEntitySchemaColumnType.DateTime
        },
        entityName: { type: ClickHouseDBEntitySchemaColumnType.Varchar },
        entityPrimaryKeyValue: {
          type: ClickHouseDBEntitySchemaColumnType.Varchar
        },
        entityPrimaryKeysAdditionalData: {
          type: ClickHouseDBEntitySchemaColumnType.JSON
        },
        id: { primary: true, type: ClickHouseDBEntitySchemaColumnType.UUID },
        userId: { type: ClickHouseDBEntitySchemaColumnType.BigInteger }
      },
      tableName: 'entityAuditLogs',
      name: 'entityAuditLog'
    }
  };
