import { AppConfigDataNoSQL, DataSaveOnConflict } from '@node-c/core';

import { ChainableCommander } from 'ioredis';

export interface AddSetCommandsOptions {
  handle: string;
  keepTTL?: boolean;
  overwrite: boolean;
  ttl?: number;
  value: string;
}

export interface GetOptions {
  parseToJSON?: boolean;
  transactionId?: string;
  withValues?: boolean;
}

export interface RedisConnectionSettings {
  failOnConnectionError: boolean;
  host: string;
  password?: string;
  port: number;
  type: AppConfigDataNoSQL['type'];
  user?: string;
}

export enum RedisHashFieldTTLCommand {
  HExpire = 'HEXPIRE',
  HSetEx = 'HSETEX'
}

export interface RedisStoreModuleOptions {
  dataModuleName: string;
}

export interface RedisStoreTransaction {
  commanders: Map<number | string, ChainableCommander>;
  /*
   * the commands only run when the transaction ends, so the reads inside it get the queued values from here
   * (null for a deleted handle)
   */
  values: Map<string, string | null>;
}

export type ScanOptions = {
  cursor?: number;
  nodeIndex?: number;
  parseToJSON?: boolean;
  withValues?: boolean;
} & (
  | {
      count?: number;
      scanAll: true;
    }
  | {
      count: number;
      scanAll?: false;
    }
);

export interface ScanValue {
  field: string;
  value: string;
}

export interface SetOptions {
  keepTTL?: boolean;
  onConflict?: DataSaveOnConflict;
  transactionId?: string;
  ttl?: number;
}

export interface StoreDeleteOptions {
  transactionId?: string;
}
