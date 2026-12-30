import { Inject, Injectable } from '@nestjs/common';

import { DataUpdateResult } from '@node-c/core';
import {
  BulkCreateOptions,
  BulkCreatePrivateOptions,
  Constants,
  CreateOptions,
  CreatePrivateOptions,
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
