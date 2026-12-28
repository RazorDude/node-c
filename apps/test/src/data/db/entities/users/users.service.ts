import { Inject, Injectable } from '@nestjs/common';

import { DataFindResults, DataUpdateResult } from '@node-c/core';
import {
  BulkCreateOptions,
  BulkCreatePrivateOptions,
  Constants,
  CreateOptions,
  CreatePrivateOptions,
  FindOneOptions,
  FindOptions,
  UpdateOptions,
  UpdatePrivateOptions
} from '@node-c/data-rdb';
import {
  TypeORMDBEntityService,
  TypeORMDBRepository
} from '@node-c/data-typeorm';

import ld from 'lodash';

import {
  DataDBUsersCreateUserData,
  DataDBUsersDataEntityServiceData,
  DataDBUsersFindOnePrivateOptions,
  DataDBUsersFindPrivateOptions,
  DataDBUsersUpdateUserData
} from './users.definitions.js';
import { DataDBUser, DataDBUserEntitySchema } from './users.entity.js';

@Injectable()
export class DataDBUsersService extends TypeORMDBEntityService<
  DataDBUser,
  DataDBUsersDataEntityServiceData<DataDBUser>
> {
  protected secretFields: (
    | 'mfaTOTPLastUsedStep'
    | 'mfaTOTPRecoveryCodes'
    | 'mfaTOTPSecret'
    | 'password'
  )[] = [
    'mfaTOTPLastUsedStep',
    'mfaTOTPRecoveryCodes',
    'mfaTOTPSecret',
    'password'
  ];

  constructor(
    @Inject(Constants.RDB_ENTITY_REPOSITORY)
    repository: TypeORMDBRepository<DataDBUser>
  ) {
    super(repository, DataDBUserEntitySchema);
  }

  async bulkCreate(
    data: Partial<DataDBUser>[],
    options?: BulkCreateOptions,
    privateOptions?: BulkCreatePrivateOptions
  ): Promise<DataDBUser[]> {
    const createResults = await super.bulkCreate(data, options, privateOptions);
    const users: DataDBUser[] = [];
    for (const createResult of createResults) {
      users.push(ld.omit(createResult, this.secretFields));
    }
    return users;
  }

  async create(
    data: DataDBUsersCreateUserData,
    options: CreateOptions,
    privateOptions: CreatePrivateOptions
  ): Promise<DataDBUser> {
    const createResult: DataDBUser =
      await TypeORMDBEntityService.prototype.create.call(
        this,
        data,
        options,
        privateOptions
      );
    return ld.omit(createResult, this.secretFields);
  }

  async find(
    options: FindOptions,
    privateOptions?: DataDBUsersFindPrivateOptions
  ): Promise<DataFindResults<DataDBUser>> {
    const findResults = await super.find(options, privateOptions);
    if (privateOptions?.withSecretFields) {
      return findResults;
    }
    return {
      ...findResults,
      items: findResults.items.map((item) => ld.omit(item, this.secretFields))
    };
  }

  async findOne(
    options: FindOneOptions,
    privateOptions?: DataDBUsersFindOnePrivateOptions
  ): Promise<DataDBUser | null> {
    const item = await super.findOne(options, privateOptions);
    if (privateOptions?.withSecretFields) {
      return item;
    }
    return item ? ld.omit(item, this.secretFields) : item;
  }

  update(
    data: DataDBUsersUpdateUserData,
    options: UpdateOptions,
    privateOptions?: UpdatePrivateOptions
  ): Promise<DataUpdateResult<DataDBUser>> {
    return TypeORMDBEntityService.prototype.update.call(
      this,
      ld.omit(data, ['password']),
      options,
      { ...privateOptions, processFiltersAllowedFieldsEnabled: true }
    );
  }
}
