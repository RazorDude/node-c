import { GenericObject } from '@node-c/core';

export interface IAMMFACompleteData {
  mfaType?: IAMMFAType;
}

export interface IAMMFACompleteOptions<Context> {
  context: Context;
}

export interface IAMMFACompleteResult {
  publicData?: GenericObject;
  userDataToUpdate?: GenericObject;
  valid: boolean;
}

export interface IAMMFAInitiateData {
  mfaType?: IAMMFAType;
}

export interface IAMMFAInitiateOptions<Context> {
  context: Context;
}

export interface IAMMFAInitiateResult {
  publicData?: GenericObject;
  userDataToUpdate?: GenericObject;
  valid: boolean;
}

export enum IAMMFAType {
  Local = 'local',
  TOTP = 'totp'
}
