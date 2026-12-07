import { AppConfigDataRDB } from '@node-c/core';

export type DataDBModuleConfig = AppConfigDataRDB & {
  passwordHashing: { algorithm: string; secret: string };
};
