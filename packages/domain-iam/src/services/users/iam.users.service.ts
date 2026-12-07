import { Injectable } from '@nestjs/common';

import {
  DOMAIN_ENTITY_SERVICE_DEFAULT_METHODS,
  DataDefaultData,
  DataEntityService,
  DomainEntityService,
  DomainEntityServiceDefaultData,
  LoggerService
} from '@node-c/core';

import {
  IAMUserWithPermissionsData,
  IAMUsersGetUserWithPermissionsDataOptions,
  IAMUsersGetUserWithPermissionsDataPrivateOptions
} from './iam.users.definitions.js';

@Injectable()
export abstract class IAMUsersService<
  User extends object,
  EntityService extends DataEntityService<User, DataEntityServiceData>,
  Data extends DomainEntityServiceDefaultData<User> =
    DomainEntityServiceDefaultData<User>,
  AdditionalEntityServices extends
    | Record<string, DataEntityService<Partial<User>, DataDefaultData<object>>>
    | undefined = undefined,
  DataEntityServiceData extends DataDefaultData<User> = DataDefaultData<User>
> extends DomainEntityService<
  User,
  EntityService,
  Data,
  AdditionalEntityServices,
  DataEntityServiceData
> {
  constructor(
    dataEntityService: EntityService,
    // oxlint-disable-next-line eslint/default-param-last -- False positive.
    defaultMethods: string[] = DOMAIN_ENTITY_SERVICE_DEFAULT_METHODS,
    logger: LoggerService,
    additionalDataEntityServices?: AdditionalEntityServices
  ) {
    super(
      dataEntityService,
      defaultMethods,
      logger,
      additionalDataEntityServices
    );
  }

  abstract getUserWithPermissionsData(
    options: IAMUsersGetUserWithPermissionsDataOptions,
    privateOptions?: IAMUsersGetUserWithPermissionsDataPrivateOptions
  ): Promise<IAMUserWithPermissionsData<User, unknown> | null>;
}
