import type {
  AppConfigDomainIAM,
  AppConfigDomainIAMMFATOTPAlgorithm
} from '@node-c/core';

import type {
  IAMMFACompleteData,
  IAMMFACompleteOptions,
  IAMMFACompleteResult,
  IAMMFAInitiateData,
  IAMMFAInitiateOptions,
  IAMMFAInitiateResult
} from '../mfa/iam.mfa.definitions.js';

export interface IAMMFATOTPCompleteData extends IAMMFACompleteData {
  mfaCode?: string;
  mfaRecoveryCode?: string;
}

export type IAMMFATOTPCompleteOptions<Context> = IAMMFACompleteOptions<Context>;

export type IAMMFATOTPCompleteResult = IAMMFACompleteResult;

export interface IAMMFATOTPGenerateCodeData {
  algorithm: AppConfigDomainIAMMFATOTPAlgorithm;
  digits: number;
  secret: Buffer;
  step: number;
}

export type IAMMFATOTPInitiateData = IAMMFAInitiateData;

export type IAMMFATOTPInitiateOptions<Context> = IAMMFAInitiateOptions<Context>;

export type IAMMFATOTPInitiateResult = IAMMFAInitiateResult;

export type IAMMFATOTPSettings = NonNullable<
  NonNullable<AppConfigDomainIAM['mfaServiceSettings']>['totp']
>;

export interface IAMMFATOTPUserFields {
  mfaIsEnabled?: boolean;
  mfaTOTPLastUsedStep?: number | null;
  mfaTOTPRecoveryCodes?: string | null;
  mfaTOTPSecret?: string | null;
}

export interface IAMMFATOTPVerifyCodeData {
  code: string;
  lastUsedStep: number;
  secret: Buffer;
}
