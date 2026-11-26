import { Inject, Injectable } from '@nestjs/common';

import {
  ConfigProviderService,
  DataDeleteResult,
  DataFindResults,
  DataUpdateResult,
  LoggerService
} from '@node-c/core';
import {
  BulkCreateOptions,
  BulkCreatePrivateOptions,
  Constants,
  CreateOptions,
  CreatePrivateOptions,
  DeleteOptions,
  DeletePrivateOptions,
  FindOneOptions,
  FindOnePrivateOptions,
  FindOptions,
  FindPrivateOptions,
  SQLQueryBuilderService,
  UpdateOptions,
  UpdatePrivateOptions
} from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import { DataDBCourse, DataDBCourseEntity } from './courses.entity.js';

// forced transactions, so that the e2e tests use the transactional paths of the RDB entity service
@Injectable()
export class DataDBCoursesService extends TypeORMDBEntityService<DataDBCourse> {
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    qb: SQLQueryBuilderService,
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBCourse>
  ) {
    super(configProvider, logger, qb, repository, DataDBCourseEntity);
  }

  bulkCreate(
    data: Partial<DataDBCourse>[],
    options?: BulkCreateOptions,
    privateOptions?: BulkCreatePrivateOptions
  ): Promise<DataDBCourse[]> {
    return super.bulkCreate(
      data,
      { ...options, forceTransaction: true },
      privateOptions
    );
  }

  create(
    data: Partial<DataDBCourse>,
    options?: CreateOptions,
    privateOptions?: CreatePrivateOptions
  ): Promise<DataDBCourse> {
    return super.create(
      data,
      { ...options, forceTransaction: true },
      privateOptions
    );
  }

  delete(
    options: DeleteOptions,
    privateOptions?: DeletePrivateOptions
  ): Promise<DataDeleteResult<DataDBCourse>> {
    return super.delete({ ...options, forceTransaction: true }, privateOptions);
  }

  find(
    options: FindOptions,
    privateOptions?: FindPrivateOptions
  ): Promise<DataFindResults<DataDBCourse>> {
    return super.find({ ...options, forceTransaction: true }, privateOptions);
  }

  findOne(
    options: FindOneOptions,
    privateOptions?: FindOnePrivateOptions
  ): Promise<DataDBCourse | null> {
    return super.findOne(
      { ...options, forceTransaction: true },
      privateOptions
    );
  }

  update(
    data: Partial<DataDBCourse>,
    options: UpdateOptions,
    privateOptions?: UpdatePrivateOptions
  ): Promise<DataUpdateResult<DataDBCourse>> {
    return super.update(
      data,
      { ...options, forceTransaction: true },
      privateOptions
    );
  }
}
