import { type DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule, getDataSourceToken } from '@nestjs/typeorm';

import { Constants as CoreConstants } from '@node-c/core';
import { Constants, SQLQueryBuilderService } from '@node-c/data-rdb';

import { DataSource, EntityManager, ObjectLiteral } from 'typeorm';

import { TypeORMDBRepositoryModuleOptions } from './typeorm.repository.definitions.js';
import { TypeORMDBRepository } from './typeorm.repository.js';

@Module({})
export class TypeORMDBRepositoryModule {
  static register<Entity extends ObjectLiteral>(
    options: TypeORMDBRepositoryModuleOptions
  ): DynamicModule {
    const { connectionName, entityClass, dataModuleName } = options;
    return {
      module: TypeORMDBRepositoryModule,
      imports: [TypeOrmModule.forFeature([entityClass], connectionName)],
      providers: [
        { provide: CoreConstants.DATA_MODULE_NAME, useValue: dataModuleName },
        {
          provide: Constants.RDB_REPOSITORY_CONNECTION_NAME,
          useValue: connectionName
        },
        {
          provide: SQLQueryBuilderService,
          useFactory: (
            sqlQueryBuilderService: SQLQueryBuilderService
          ): SQLQueryBuilderService => sqlQueryBuilderService,
          inject: [
            `${dataModuleName}${Constants.SQL_BUILDER_SERVICE_TOKEN_SUFFIX}`
          ]
        },
        {
          provide: Constants.RDB_REPOSITORY_ENTITY_CLASS,
          useValue: entityClass
        },
        {
          provide: Constants.RDB_REPOSITORY_DATASOURCE,
          useFactory: (dataSource: DataSource): DataSource => dataSource,
          inject: [getDataSourceToken(connectionName)]
        },
        TypeORMDBRepository<Entity>,
        {
          provide: Constants.RDB_ENTITY_REPOSITORY,
          useExisting: TypeORMDBRepository<Entity>
        },
        {
          provide: Constants.RDB_ENTITY_MANAGER,
          useFactory: (
            repository: TypeORMDBRepository<Entity>
          ): EntityManager => repository.manager,
          inject: [TypeORMDBRepository<Entity>]
        }
      ],
      exports: [
        CoreConstants.DATA_MODULE_NAME,
        TypeOrmModule,
        SQLQueryBuilderService,
        Constants.RDB_ENTITY_MANAGER,
        Constants.RDB_ENTITY_REPOSITORY,
        Constants.RDB_REPOSITORY_DATASOURCE
      ]
    };
  }
}
