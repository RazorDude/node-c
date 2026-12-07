import { ConfigProviderService, LoggerService } from '@node-c/core';

import {
  IAMMFACompleteData,
  IAMMFACompleteOptions,
  IAMMFACompleteResult,
  IAMMFAInitiateData,
  IAMMFAInitiateOptions,
  IAMMFAInitiateResult
} from './iam.mfa.definitions.js';

// TODO: local MFA implementation
export abstract class IAMMFAService<
  CompleteContext extends object,
  InitiateContext extends object = object
> {
  userSecretFields: string[] = [];

  constructor(
    protected configProvider: ConfigProviderService,
    protected logger: LoggerService,
    protected moduleName: string
  ) {}

  abstract complete(
    data: IAMMFACompleteData,
    options: IAMMFACompleteOptions<CompleteContext>
  ): Promise<IAMMFACompleteResult>;

  abstract initiate(
    data: IAMMFAInitiateData,
    options: IAMMFAInitiateOptions<InitiateContext>
  ): Promise<IAMMFAInitiateResult>;
}
