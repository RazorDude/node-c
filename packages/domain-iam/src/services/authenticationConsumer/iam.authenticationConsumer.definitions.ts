import {
  IAMAuthenticationCompleteData,
  IAMAuthenticationCompleteOptions,
  IAMAuthenticationCompleteResult,
  IAMAuthenticationGetUserAuthenticationConfigResult,
  IAMAuthenticationGetUserDataFromExternalTokenPayloadsData,
  IAMAuthenticationGetUserDataFromExternalTokenPayloadsResult,
  IAMAuthenticationInitiateData,
  IAMAuthenticationInitiateOptions,
  IAMAuthenticationInitiateResult,
  IAMAuthenticationRefreshExternalAccessTokenData,
  IAMAuthenticationRefreshExternalAccessTokenResult,
  IAMAuthenticationVerifyExternalAccessTokenData,
  IAMAuthenticationVerifyExternalAccessTokenResult
} from '../authentication/iam.authentication.definitions.js';

export type IAMAuthenticationConsumerCompleteData =
  IAMAuthenticationCompleteData;

export type IAMAuthenticationConsumerCompleteOptions<Context extends object> =
  IAMAuthenticationCompleteOptions<Context>;

export interface IAMAuthenticationConsumerCompleteResult extends IAMAuthenticationCompleteResult {
  idToken?: string;
  refreshToken?: string;
}

export type IAMAuthenticationConsumerGetUserAuthenticationConfigResult =
  IAMAuthenticationGetUserAuthenticationConfigResult;

export type IAMAuthenticationConsumerGetUserDataFromExternalTokenPayloadsData =
  IAMAuthenticationGetUserDataFromExternalTokenPayloadsData;

export type IAMAuthenticationConsumerGetUserDataFromExternalTokenPayloadsResult =
  IAMAuthenticationGetUserDataFromExternalTokenPayloadsResult;

export type IAMAuthenticationConsumerInitiateData =
  IAMAuthenticationInitiateData;

export type IAMAuthenticationConsumerInitiateOptions<Context extends object> =
  IAMAuthenticationInitiateOptions<Context>;

export type IAMAuthenticationConsumerInitiateResult =
  IAMAuthenticationInitiateResult;

export type IAMAuthenticationConsumerRefreshExternalAccessTokenData =
  IAMAuthenticationRefreshExternalAccessTokenData;
export type IAMAuthenticationConsumerRefreshExternalAccessTokenResult =
  IAMAuthenticationRefreshExternalAccessTokenResult;

export type IAMAuthenticationConsumerVerifyExternalAccessTokenData =
  IAMAuthenticationVerifyExternalAccessTokenData;

export type IAMAuthenticationConsumerVerifyExternalAccessTokenResult =
  IAMAuthenticationVerifyExternalAccessTokenResult;
