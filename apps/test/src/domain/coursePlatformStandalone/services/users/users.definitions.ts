import {
  DomainBulkCreateOptions,
  DomainCreateData,
  DomainEntityServiceDefaultData,
  DomainUpdateData
} from '@node-c/core';
import {
  IAMUsersGetUserWithPermissionsDataOptions,
  IAMUsersGetUserWithPermissionsDataPrivateOptions
} from '@node-c/domain-iam';

import {
  DataDBUsersCreateUserData,
  DataDBUsersUpdateUserData
} from '../../../../data/db/entities/users/users.definitions.js';

export type DomainCoursePlatformStandaloneUsersBulkCreateOptions =
  DomainBulkCreateOptions<{
    // the names of the user fields, with the column headers of the imported file as the keys
    columnMapping: Record<string, string>;
  }>;

export type DomainCoursePlatformStandaloneUsersServiceCreateData<User> =
  DomainCreateData<User> & DataDBUsersCreateUserData;

export type DomainCoursePlatformStandaloneUsersServiceData<User> =
  DomainEntityServiceDefaultData<User> & {
    Create: DomainCoursePlatformStandaloneUsersServiceCreateData<User>;
    Update: DomainCoursePlatformStandaloneUsersServiceUpdateData<User>;
  };

export type DomainCoursePlatformStandaloneUsersServiceUpdateData<User> =
  DomainUpdateData<User> & DataDBUsersUpdateUserData;

export type DomainCoursePlatformStandaloneUsersGetUserWithPermissionsDataOptions =
  IAMUsersGetUserWithPermissionsDataOptions;

export type DomainCoursePlatformStandaloneUsersGetUserWithPermissionsDataPrivateOptions =
  IAMUsersGetUserWithPermissionsDataPrivateOptions;
