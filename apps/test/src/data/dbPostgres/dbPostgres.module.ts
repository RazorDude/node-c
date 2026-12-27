import { type DynamicModule, Module } from '@nestjs/common';

import { TypeORMDBModule } from '@node-c/data-typeorm';

import { Constants } from '../../common/definitions/common.constants.js';

import * as FolderData from './entities/dbPostgres.entities.js';

@Module({})
export class DataDBPostgresModule extends TypeORMDBModule {
  static register(): DynamicModule {
    return TypeORMDBModule.register({
      connectionName: Constants.DATA_DB_POSTGRES_MODULE_CONNECTION_NAME,
      folderData: FolderData,
      moduleClass: DataDBPostgresModule,
      moduleName: Constants.DATA_DB_POSTGRES_MODULE_NAME
    });
  }
}
