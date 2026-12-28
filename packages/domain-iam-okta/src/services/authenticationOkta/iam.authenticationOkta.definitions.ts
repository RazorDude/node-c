import { GenericObject } from '@node-c/core';
import {
  IAMAuthenticationGetUserDataFromExternalTokenPayloadsData,
  IAMAuthenticationGetUserDataFromExternalTokenPayloadsResult,
  IAMAuthenticationOAuth2CompleteData,
  IAMAuthenticationOAuth2CompleteOptions,
  IAMAuthenticationOAuth2CompleteResult,
  IAMAuthenticationOAuth2GetUserAuthenticationConfigResult,
  IAMAuthenticationOAuth2InitiateData,
  IAMAuthenticationOAuth2InitiateOptions,
  IAMAuthenticationOAuth2InitiateResult,
  IAMAuthenticationRefreshExternalAccessTokenData,
  IAMAuthenticationRefreshExternalAccessTokenResult
} from '@node-c/domain-iam';

export type IAMAuthenticationOktaCompleteData =
  IAMAuthenticationOAuth2CompleteData;

export type IAMAuthenticationOktaCompleteOptions<Context extends object> =
  IAMAuthenticationOAuth2CompleteOptions<Context>;

export interface IAMAuthenticationOktaCompleteResult extends IAMAuthenticationOAuth2CompleteResult {
  idToken: string;
  refreshToken: string;
}

export type IAMAuthenticationOktaGetUserAuthenticationConfigResult =
  IAMAuthenticationOAuth2GetUserAuthenticationConfigResult;

// the claims that Okta's id token and userinfo reply have for the user are strings
export interface IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsData extends IAMAuthenticationGetUserDataFromExternalTokenPayloadsData {
  userData?: { data?: { user?: GenericObject<string> } };
}

export type IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult =
  IAMAuthenticationGetUserDataFromExternalTokenPayloadsResult;

export interface IAMAuthenticationOktaInitiateData extends IAMAuthenticationOAuth2InitiateData {
  scope: string;
}

export type IAMAuthenticationOktaInitiateOptions<Context extends object> = Omit<
  IAMAuthenticationOAuth2InitiateOptions<Context>,
  'generateNonce' | 'withPCKE'
>;

export interface IAMAuthenticationOktaInitiateResult extends IAMAuthenticationOAuth2InitiateResult {
  authorizationCodeRequestURL: string;
  codeChallenge: string;
  codeVerifier: string;
  nonce: string;
  state: string;
}

export type IAMAuthenticationOktaRefreshExternalAccessTokenData =
  IAMAuthenticationRefreshExternalAccessTokenData;
export type IAMAuthenticationOktaRefreshExternalAccessTokenResult =
  IAMAuthenticationRefreshExternalAccessTokenResult;
