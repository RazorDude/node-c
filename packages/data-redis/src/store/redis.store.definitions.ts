import { AppConfigDataNoSQL } from '@node-c/core';

export interface GetOptions {
  parseToJSON?: boolean;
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

export interface RedisStoreModuleOptions {
  dataModuleName: string;
}

export interface ScanOptions {
  count?: number;
  cursor?: number;
  parseToJSON?: boolean;
  scanAll?: boolean;
  withValues?: boolean;
}

export interface ScanValue {
  field: string;
  value: string;
}

export interface SetOptions {
  transactionId?: string;
  ttl?: number;
}

export interface StoreDeleteOptions {
  transactionId?: string;
}
