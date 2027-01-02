import {
  IAMAuthenticationCompleteData,
  IAMAuthenticationCompleteOptions,
  IAMAuthenticationCompleteResult,
  IAMAuthenticationGetUserAuthenticationConfigResult,
  IAMAuthenticationInitiateData,
  IAMAuthenticationInitiateOptions,
  IAMAuthenticationInitiateResult
} from '../authentication/iam.authentication.definitions.js';

export type IAMAuthenticationUserLocalCompleteData =
  IAMAuthenticationCompleteData;

export interface IAMAuthenticationUserLocalCompleteOptions<
  Context extends object
> extends IAMAuthenticationCompleteOptions<Context> {
  contextIdentifierField: string;
}

export type IAMAuthenticationUserLocalCompleteResult =
  IAMAuthenticationCompleteResult;

export type IAMAuthenticationUserLocalGetUserAuthenticationConfigResult =
  IAMAuthenticationGetUserAuthenticationConfigResult;

export interface IAMAuthenticationUserLocalInitiateData extends IAMAuthenticationInitiateData {
  password: string;
}

export interface IAMAuthenticationUserLocalInitiateOptions<
  Context extends object
> extends IAMAuthenticationInitiateOptions<
  { mfaIsEnabled?: boolean; password: string } & Context
> {
  contextIdentifierField: string;
}

export type IAMAuthenticationUserLocalInitiateResult =
  IAMAuthenticationInitiateResult;
