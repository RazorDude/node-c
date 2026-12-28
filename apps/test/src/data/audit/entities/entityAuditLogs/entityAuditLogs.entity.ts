import { type DomainActionSource, GenericObject } from '@node-c/core';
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
  requestId?: string;
  source?: DomainActionSource;
  userId?: number | string;
}

export const DataAuditEntityAuditLogEntitySchema: ClickHouseDBEntitySchema<DataAuditEntityAuditLog> =
  {
    options: {
      columns: {
        action: { type: ClickHouseDBEntitySchemaColumnType.Varchar },
        dataBefore: { type: ClickHouseDBEntitySchemaColumnType.JSON },
        dataAfter: { type: ClickHouseDBEntitySchemaColumnType.JSON },
        datetime: {
          isCreationDate: true,
          type: ClickHouseDBEntitySchemaColumnType.DateTime
        },
        deletedAt: {
          isDeletionDate: true,
          nullable: true,
          type: ClickHouseDBEntitySchemaColumnType.DateTime
        },
        entityName: { type: ClickHouseDBEntitySchemaColumnType.Varchar },
        entityPrimaryKeyValue: {
          type: ClickHouseDBEntitySchemaColumnType.Varchar
        },
        entityPrimaryKeysAdditionalData: {
          type: ClickHouseDBEntitySchemaColumnType.JSON
        },
        id: {
          generated: true,
          primary: true,
          type: ClickHouseDBEntitySchemaColumnType.UUIDV7
        },
        requestId: {
          nullable: true,
          type: ClickHouseDBEntitySchemaColumnType.Varchar
        },
        source: {
          nullable: true,
          type: ClickHouseDBEntitySchemaColumnType.Varchar
        },
        userId: {
          nullable: true,
          type: ClickHouseDBEntitySchemaColumnType.BigInteger
        }
      },
      tableName: 'entityAuditLogs',
      name: 'entityAuditLog'
    }
  };
