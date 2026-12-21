import {
  IAMAuthenticationManagerGetAuthorizedUserErrorCode,
  IAMUserWithPermissionsData
} from '@node-c/domain-iam';

export enum APIAuthorizationErrorType {
  AuthInvalid = 'authInvalid',
  AuthMissing = 'authMissing'
}

export interface APIAuthorizationResult {
  error?: APIAuthorizationErrorType;
  errorCode?: IAMAuthenticationManagerGetAuthorizedUserErrorCode;
  newTokens: APIAuthorizationTokens;
  user?: IAMUserWithPermissionsData<object, unknown>;
  userId?: number | string;
}

export interface APIAuthorizationTokens {
  accessToken?: string;
  idToken?: string;
  refreshToken?: string;
}
