import { Injectable } from '@nestjs/common';

import {
  DataDefaultData,
  DataEntityService,
  DomainEntityService,
  DomainEntityServiceDefaultData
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
  abstract getUserWithPermissionsData(
    options: IAMUsersGetUserWithPermissionsDataOptions,
    privateOptions?: IAMUsersGetUserWithPermissionsDataPrivateOptions
  ): Promise<IAMUserWithPermissionsData<User, unknown> | null>;
}
