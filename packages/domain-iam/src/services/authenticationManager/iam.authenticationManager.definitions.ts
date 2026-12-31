import {
  AppConfigCommonDomainIAMAuthServiceConfigCompleteSettings,
  AppConfigCommonDomainIAMAuthServiceConfigInitiateSettings,
  AppConfigDomainIAMAuthenticationStep,
  GenericObject
} from '@node-c/core';

import {
  IAMAuthenticationCompleteResult,
  IAMAuthenticationInitiateResult,
  IAMAuthenticationType
} from '../authentication/iam.authentication.definitions.js';
import { IAMMFAType } from '../mfa/iam.mfa.definitions.js';
import { IAMUserWithPermissionsData } from '../users/iam.users.definitions.js';

export interface IAMAuthenticationManagerAuthenticateCompleteReturnData<
  UserData
> {
  accessToken: string;
  idToken: string;
  refreshToken?: string;
  user: UserData;
}

export interface IAMAuthenticationManagerAuthenticateOptions<
  AuthData = unknown
> {
  auth: {
    mfaType?: IAMMFAType;
    type: IAMAuthenticationType | string;
  } & AuthData;
  filters?: GenericObject;
  mainFilterField: string;
  rememberUser?: boolean;
  step?: AppConfigDomainIAMAuthenticationStep;
}

export type IAMAuthenticationManagerAuthenticateReturnData<UserData> =
  | IAMAuthenticationManagerAuthenticateCompleteReturnData<UserData>
  | { nextStepsRequired: boolean };

export type IAMAuthenticationManagerExecuteStepData<AuthData = unknown> = Omit<
  IAMAuthenticationManagerAuthenticateOptions<AuthData>,
  'rememberUser' | 'step'
>;

export interface IAMAuthenticationManagerExecuteStepOptions {
  initiateStepResult?:
    | IAMAuthenticationCompleteResult
    | IAMAuthenticationInitiateResult;
  name: AppConfigDomainIAMAuthenticationStep;
  stepConfig:
    | AppConfigCommonDomainIAMAuthServiceConfigCompleteSettings
    | AppConfigCommonDomainIAMAuthServiceConfigInitiateSettings;
}

export interface IAMAuthenticationManagerExecuteStepResult<
  User extends object
> {
  stepResult: IAMAuthenticationCompleteResult | IAMAuthenticationInitiateResult;
  user: IAMUserWithPermissionsData<User, unknown> | null;
  userFilterField?: string | undefined;
  userFilterValue?: unknown;
}

export enum IAMAuthenticationManagerGetAuthorizedUserErrorCode {
  MissingUserId = 'MISSING_USER_ID',
  UserNotFound = 'USER_NOT_FOUND'
}

export interface IAMAuthenticationManagerGetAuthorizedUserOptions {
  localSearchEnabled?: boolean;
}

export interface IAMAuthenticationManagerGetAuthorizedUserResult {
  errorCode?: IAMAuthenticationManagerGetAuthorizedUserErrorCode;
  user?: IAMUserWithPermissionsData<object, unknown>;
}

export interface IAMAuthenticationManagerRenewTokensData {
  accessToken: string;
  refreshToken: string;
}

export interface IAMAuthenticationManagerRenewTokensResult {
  newAccessToken: string;
  newIdToken?: string;
  newRefreshToken?: string;
}

export interface IAMAuthenticationManagerStepUserData<User extends object> {
  user: IAMUserWithPermissionsData<User, unknown> | null;
  userFilterField?: string;
  userFilterValue?: unknown;
}

export interface IAMAuthenticationManagerUserTokenEnityFields<
  UserId = unknown
> {
  accessToken?: string;
  refreshToken?: string;
  userId: UserId;
  user?: IAMUserWithPermissionsData<object, unknown>;
}

export enum IAMAuthenticationManagerUserTokenUserIdentifier {
  FieldName = 'userId'
}
