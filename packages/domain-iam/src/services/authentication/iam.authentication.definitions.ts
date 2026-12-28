import {
  AppConfigCommonDomainIAMAuthServiceConfigStepSettings,
  GenericObject
} from '@node-c/core';

import { IAMMFAType } from '../mfa/iam.mfa.definitions.js';

export interface IAMAuthenticationCompleteData {
  mfaType?: IAMMFAType;
}

export interface IAMAuthenticationCompleteOptions<Context> {
  context: Context;
  contextIdentifierField?: string;
  initiateStepResult?:
    | IAMAuthenticationCompleteResult
    | IAMAuthenticationInitiateResult;
  mfaOptions?: unknown;
}

export enum IAMAuthenticationType {
  OAuth2 = 'oauth2',
  UserLocal = 'userLocal'
}

export interface IAMAuthenticationCompleteResult {
  accessToken?: string;
  // in seconds, like the OAuth2 expires_in
  accessTokenExpiresIn?: number;
  idToken?: string;
  mfaPublicData?: GenericObject;
  mfaUsed?: boolean;
  mfaValid?: boolean;
  refreshToken?: string;
  // in seconds, like the OAuth2 expires_in
  refreshTokenExpiresIn?: number;
  userDataToUpdate?: GenericObject;
  valid: boolean;
}

export type IAMAuthenticationGetUserAuthenticationConfigResult =
  AppConfigCommonDomainIAMAuthServiceConfigStepSettings;

export interface IAMAuthenticationGetPayloadsFromExternalTokensData {
  accessToken?: string;
  idToken?: string;
  refreshToken?: string;
}

export interface IAMAuthenticationGetPayloadsFromExternalTokensResult {
  accessTokenPayload?: unknown;
  refreshTokenPayload?: unknown;
  userData?: IAMAuthenticationUserData;
}

export interface IAMAuthenticationGetUserDataFromExternalTokenPayloadsData {
  accessTokenPayload?: GenericObject;
  refreshTokenPayload?: GenericObject;
  userData?: IAMAuthenticationUserData;
}

export interface IAMAuthenticationGetUserDataFromExternalTokenPayloadsResult {
  email?: string;
  firstName?: string;
  lastName?: string;
}

export interface IAMAuthenticationInitiateData {
  mfaType?: IAMMFAType;
}

export interface IAMAuthenticationInitiateOptions<Context> {
  context: Context;
  contextIdentifierField?: string;
  mfaOptions?: unknown;
}

export interface IAMAuthenticationInitiateResult {
  mfaPublicData?: GenericObject;
  mfaUsed?: boolean;
  mfaValid?: boolean;
  userDataToUpdate?: GenericObject;
  valid: boolean;
}

export type IAMAuthenticationRefreshExternalAccessTokenData = {
  accessToken: string;
  refreshToken: string;
};

export interface IAMAuthenticationRefreshExternalAccessTokenResult {
  error?: string;
  newAccessToken?: string;
  newRefreshToken?: string;
}

export interface IAMAuthenticationUserData extends GenericObject {
  data?: { user?: GenericObject } & GenericObject;
}

export interface IAMAuthenticationVerifyExternalAccessTokenData {
  accessToken: string;
  refreshToken?: string;
}

export interface IAMAuthenticationVerifyExternalAccessTokenResult {
  accessTokenPayload?: unknown;
  error?: unknown;
  newAccessToken?: string;
  newRefreshToken?: string;
  refreshTokenPayload?: unknown;
}

export interface IAMAuthenticationVerifyTokenOptions {
  audiences?: string[];
  issuer?: string;
  secret?: string;
}
