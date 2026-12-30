import { Module } from '@nestjs/common';

import { TypeORMDBRepositoryModule } from '@node-c/data-typeorm';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataDBCourseRatingEntitySchema } from './courseRatings.entity.js';
import { DataDBCourseRatingsService } from './courseRatings.service.js';

@Module({
  imports: [
    TypeORMDBRepositoryModule.register({
      connectionName: Constants.DATA_DB_MODULE_CONNECTION_NAME,
      entityClass: DataDBCourseRatingEntitySchema,
      dataModuleName: Constants.DATA_DB_MODULE_NAME
    })
  ],
  providers: [DataDBCourseRatingsService],
  exports: [DataDBCourseRatingsService]
})
export class DataDBCourseRatingsModule {}
