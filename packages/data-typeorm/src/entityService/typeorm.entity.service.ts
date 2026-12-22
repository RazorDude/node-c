import { HttpStatus } from '@nestjs/common';

import { ApplicationError, DataDefaultData } from '@node-c/core';
import { PostgresErrorCode, RDBEntityService } from '@node-c/data-rdb';

import { EntitySchema, ObjectLiteral } from 'typeorm';

import { TypeORMDBRepository } from '../repository/typeorm.repository.js';

export class TypeORMDBEntityService<
  Entity extends ObjectLiteral,
  Data extends DataDefaultData<Entity> = DataDefaultData<Entity>
> extends RDBEntityService<Entity, Data> {
  static handledErrorCodes = new Set([
    'ER_DUP_ENTRY',
    'ER_NO_DEFAULT_FOR_FIELD',
    'ER_NO_REFERENCED_ROW',
    'ER_NO_REFERENCED_ROW_2',
    'SQLITE_CONSTRAINT',
    // better-sqlite3 reports the extended result codes
    'SQLITE_CONSTRAINT_CHECK',
    'SQLITE_CONSTRAINT_FOREIGNKEY',
    'SQLITE_CONSTRAINT_NOTNULL',
    'SQLITE_CONSTRAINT_PRIMARYKEY',
    'SQLITE_CONSTRAINT_UNIQUE',
    PostgresErrorCode.UniqueViolation
  ]);

  constructor(
    protected repository: TypeORMDBRepository<Entity>,
    protected schema: EntitySchema
  ) {
    super(repository, schema);
  }

  /*
   * Converts the known DB errors (see handledErrorCodes) into ApplicationErrors with status 400.
   * Any other error is returned as is.
   */
  protected processDBError(e: unknown): unknown {
    const error = e as Record<string, unknown>;
    const errorMessage = (error.message as string) || '';
    if (
      !TypeORMDBEntityService.handledErrorCodes.has(`${String(error.code)}`)
    ) {
      return e;
    }
    if (error.code === PostgresErrorCode.UniqueViolation) {
      // Postgres names the duplicate column only in the detail, e.g. "Key (email)=(a@b.c) already exists."
      const result = /^Key \((.*)\)=/u.exec(
        typeof error.detail === 'string' ? error.detail : ''
      );
      return new ApplicationError(
        `${String(error.table)}: ${result ? result[1] : 'a column value you have provided'} needs to be unique.`,
        { cause: e, statusCode: HttpStatus.BAD_REQUEST }
      );
    }
    return new ApplicationError(
      `[RBDEntityService][${String(error.code)}]: ${errorMessage}${errorMessage.endsWith('.') ? '' : '.'}`,
      {
        cause: e,
        statusCode: HttpStatus.BAD_REQUEST
      }
    );
  }
}
