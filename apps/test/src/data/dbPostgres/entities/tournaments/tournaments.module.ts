import { Module } from '@nestjs/common';

import { TypeORMDBRepositoryModule } from '@node-c/data-typeorm';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataDBPostgresTournamentEntitySchema } from './tournaments.entity.js';
import { DataDBPostgresTournamentsService } from './tournaments.service.js';

@Module({
  imports: [
    TypeORMDBRepositoryModule.register({
      connectionName: Constants.DATA_DB_POSTGRES_MODULE_CONNECTION_NAME,
      entityClass: DataDBPostgresTournamentEntitySchema,
      dataModuleName: Constants.DATA_DB_POSTGRES_MODULE_NAME
    })
  ],
  providers: [DataDBPostgresTournamentsService],
  exports: [DataDBPostgresTournamentsService]
})
export class DataDBPostgresTournamentsModule {}
