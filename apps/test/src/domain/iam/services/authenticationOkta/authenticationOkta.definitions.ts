import {
  IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsData,
  IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult
} from '@node-c/domain-iam-okta';

import { DataCacheUser } from '../../../../data/cache/entities/users/users.entity.js';

export type DomainIAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsData =
  IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsData;

export type DomainIAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult =
  IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult & {
    accountStatusId: number;
    assignedRoles: { id: number }[];
    initialPassword: string;
    phoneNumber?: string;
  };

export type DomainIAMAuthenticationOktaUserFields = DataCacheUser;
