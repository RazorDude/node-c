import { Module } from '@nestjs/common';

import { TypeORMDBRepositoryModule } from '@node-c/data-typeorm';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataDBPostgresCourseTagEntitySchema } from './courseTags.entity.js';
import { DataDBPostgresCourseTagsService } from './courseTags.service.js';

@Module({
  imports: [
    TypeORMDBRepositoryModule.register({
      connectionName: Constants.DATA_DB_POSTGRES_MODULE_CONNECTION_NAME,
      entityClass: DataDBPostgresCourseTagEntitySchema,
      dataModuleName: Constants.DATA_DB_POSTGRES_MODULE_NAME
    })
  ],
  providers: [DataDBPostgresCourseTagsService],
  exports: [DataDBPostgresCourseTagsService]
})
export class DataDBPostgresCourseTagsModule {}
