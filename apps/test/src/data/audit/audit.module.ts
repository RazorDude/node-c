import { type DynamicModule, Module } from '@nestjs/common';

import { ClickHouseDBModule } from '@node-c/data-clickhouse';

import { Constants } from '../../common/definitions/common.constants.js';
import * as FolderData from './entities/audit.entities.js';

@Module({})
export class DataAuditModule extends ClickHouseDBModule {
  static register(): DynamicModule {
    return ClickHouseDBModule.register({
      exports: [],
      folderData: FolderData,
      moduleClass: DataAuditModule,
      moduleName: Constants.DATA_AUDIT_MODULE_NAME,
      providers: []
    });
  }
}
