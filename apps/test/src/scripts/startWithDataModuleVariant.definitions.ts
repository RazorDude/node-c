import { type ModuleMetadata } from '@nestjs/common';

import {
  type AppConfigCommonDataClickHouse,
  type AppConfigCommonDataRDB
} from '@node-c/core';

export interface StartWithDataModuleVariantItem {
  config: AppConfigCommonDataClickHouse | AppConfigCommonDataRDB;
  imports: NonNullable<ModuleMetadata['imports']>;
}
