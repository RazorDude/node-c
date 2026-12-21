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

import { AppConfigTestApp } from '../../../../common/definitions/common.definitions.js';

import { DataDBUserWithPlainTextPassword } from './users.definitions.js';
import { DataDBUser, DataDBUserEntitySchema } from './users.entity.js';

// TODO: move the password properties logic away and into the domain
@Injectable()
export class DataDBUserSubscriber implements EntitySubscriberInterface<DataDBUser> {
  constructor(
    protected configProvider: ConfigProviderService<AppConfigTestApp>,
    @Inject(NodeCDataRDBConstants.RDB_REPOSITORY_DATASOURCE)
    protected readonly dataSource: DataSource
  ) {
    dataSource.subscribers.push(this);
  }

  beforeInsert(event: InsertEvent<DataDBUserWithPlainTextPassword>): void {
    this.setPasswordFromPlainTextPassword(event.entity);
  }

  beforeUpdate(event: UpdateEvent<DataDBUserWithPlainTextPassword>): void {
    this.setPasswordFromPlainTextPassword(event.entity);
  }

  hashPassword(plainTextPassword: string): string {
    const { algorithm, secret } =
      this.configProvider.config.data.db.passwordHashing;
    return crypto
      .createHmac(algorithm, secret)
      .update(plainTextPassword)
      .digest('hex');
  }

  listenTo(): string {
    return DataDBUserEntitySchema.options.name;
  }

  protected setPasswordFromPlainTextPassword(
    entity: Partial<DataDBUserWithPlainTextPassword> | undefined
  ): void {
    if (!entity?.plainTextPassword) {
      return;
    }
    const { plainTextPassword } = entity;
    if (
      !plainTextPassword.match(
        /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[a-zA-Z]).{8,}$/gmu
      )
    ) {
      throw new ApplicationError(
        'The password must contain at least 8 characters, 1 uppercase letter, 1 lowercase letter and 1 number.'
      );
    }
    entity.password = this.hashPassword(plainTextPassword);
    delete entity.plainTextPassword;
  }
}
