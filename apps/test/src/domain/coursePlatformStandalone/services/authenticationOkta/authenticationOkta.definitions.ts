import {
  IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsData,
  IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult
} from '@node-c/domain-iam-okta';

import { DataCacheStandaloneUser } from '../../../../data/cacheStandalone/entities/users/users.entity.js';

export type DomainCoursePlatformStandaloneAuthenticationOktaGetUserDataFromExternalTokenPayloadsData =
  IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsData;

export type DomainCoursePlatformStandaloneAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult =
  IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult & {
    accountStatusId: number;
    assignedRoles: { id: number }[];
    initialPassword: string;
    phoneNumber?: string;
  };

export type DomainCoursePlatformStandaloneAuthenticationOktaUserFields =
  DataCacheStandaloneUser;
