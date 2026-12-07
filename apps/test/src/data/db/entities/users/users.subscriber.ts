/* oxlint-disable eslint/require-await -- Reasons. */
import crypto from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import { ApplicationError, ConfigProviderService } from '@node-c/core';
import { Constants as NodeCDataRDBConstants } from '@node-c/data-rdb';

import {
  DataSource,
  EntitySubscriberInterface,
  InsertEvent,
  UpdateEvent
} from 'typeorm';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataDBModuleConfig } from '../../db.definitions.js';

import { DataDBUserWithPlainTextPassword } from './users.definitions.js';
import { DataDBUser, DataDBUserEntity } from './users.entity.js';

// TODO: move the password properties logic away and into the domain
@Injectable()
export class DataDBUserSubscriber implements EntitySubscriberInterface<DataDBUser> {
  constructor(
    protected configProvider: ConfigProviderService,
    @Inject(NodeCDataRDBConstants.RDB_REPOSITORY_DATASOURCE)
    protected readonly dataSource: DataSource
  ) {
    dataSource.subscribers.push(this);
  }

  async beforeInsert(
    event: InsertEvent<DataDBUserWithPlainTextPassword>
  ): Promise<void> {
    this.setPasswordFromPlainTextPassword(event.entity);
  }

  async beforeUpdate(
    event: UpdateEvent<DataDBUserWithPlainTextPassword>
  ): Promise<void> {
    this.setPasswordFromPlainTextPassword(event.entity);
  }

  listenTo(): string {
    return DataDBUserEntity.options.name;
  }

  protected setPasswordFromPlainTextPassword(
    entity: Partial<DataDBUserWithPlainTextPassword> | undefined
  ): void {
    if (!entity?.plainTextPassword) {
      return;
    }
    const { plainTextPassword } = entity;
    // validate password length and content password
    if (
      !plainTextPassword.match(
        /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[a-zA-Z]).{8,}$/gmu
      )
    ) {
      throw new ApplicationError(
        'The password must contain at least 8 characters, 1 uppercase letter, 1 lowercase letter and 1 number.'
      );
    }
    const { algorithm, secret } = (
      this.configProvider.config.data[
        Constants.DATA_DB_MODULE_NAME
      ] as DataDBModuleConfig
    ).passwordHashing;
    entity.password = crypto
      .createHmac(algorithm, secret)
      .update(plainTextPassword)
      .digest('hex');
    delete entity.plainTextPassword;
  }
}
