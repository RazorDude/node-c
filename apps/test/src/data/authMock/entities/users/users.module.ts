import { Module } from '@nestjs/common';

import { TypeORMDBRepositoryModule } from '@node-c/data-typeorm';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataAuthMockUserEntity } from './users.entity.js';
import { DataAuthMockUsersService } from './users.service.js';

@Module({
  imports: [
    TypeORMDBRepositoryModule.register({
      connectionName: Constants.DATA_AUTH_MOCK_MODULE_CONNECTION_NAME,
      entityClass: DataAuthMockUserEntity,
      dataModuleName: Constants.DATA_AUTH_MOCK_MODULE_NAME
    })
  ],
  providers: [DataAuthMockUsersService],
  exports: [DataAuthMockUsersService]
})
export class DataAuthMockUsersModule {}
