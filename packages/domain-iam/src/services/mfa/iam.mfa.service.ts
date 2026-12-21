import { Inject } from '@nestjs/common';

import {
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';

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

  @Inject(ConfigProviderService)
  protected configProvider: ConfigProviderService;
  @Inject(LoggerService)
  protected logger: LoggerService;
  @Inject(CoreConstants.DOMAIN_MODULE_NAME)
  protected moduleName: string;

  abstract complete(
    data: IAMMFACompleteData,
    options: IAMMFACompleteOptions<CompleteContext>
  ): Promise<IAMMFACompleteResult>;

  abstract initiate(
    data: IAMMFAInitiateData,
    options: IAMMFAInitiateOptions<InitiateContext>
  ): Promise<IAMMFAInitiateResult>;
}
