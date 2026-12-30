import { GenericObject } from '@node-c/core';
import { RDBEntitySchema } from '@node-c/data-rdb';

export interface ClickHouseDBEntitySchema<
  EntityClass extends GenericObject<unknown>
> extends RDBEntitySchema {
  options: {
    columns: {
      [columnName in keyof EntityClass]: ClickHouseDBEntitySchemaColumnOptions;
    };
    name: string;
    paranoid?: boolean;
    tableName: string;
  };
}

export interface ClickHouseDBEntitySchemaColumnOptions {
  createDate?: boolean;
  deleteDate?: boolean;
  generated?: boolean;
  nullable?: boolean;
  primary?: boolean;
  select?: boolean;
  type?: ClickHouseDBEntitySchemaColumnType;
  updateDate?: boolean;
}

export enum ClickHouseDBEntitySchemaColumnType {
  BigInteger = 'BIGINT',
  Boolean = 'BOOL',
  DateTime = 'DATETIME',
  Double = 'DOUBLE',
  Enum = 'ENUM',
  Integer = 'INT',
  JSON = 'JSON',
  Text = 'TEXT',
  UUIDV4 = 'UUIDV4',
  UUIDV7 = 'UUIDV7',
  Varchar = 'VARCHAR'
}

export interface ClickHouseDBRepositoryModuleOptions<
  EntityClass extends GenericObject<unknown>
> {
  entitySchema: ClickHouseDBEntitySchema<EntityClass>;
  dataModuleName: string;
}
