import {
  AppConfigDomainIAM,
  AppConfigDomainIAMAuthenticationStep,
  ApplicationError,
  GenericObject,
  HttpMethod,
  httpRequest
} from '@node-c/core';

import ld from 'lodash';

import { IAMAuthenticationService } from '../authentication/iam.authentication.service.js';

import {
  IAMAuthenticationConsumerCompleteData,
  IAMAuthenticationConsumerCompleteOptions,
  IAMAuthenticationConsumerCompleteResult,
  IAMAuthenticationConsumerGetUserAuthenticationConfigResult,
  IAMAuthenticationConsumerGetUserDataFromExternalTokenPayloadsData,
  IAMAuthenticationConsumerGetUserDataFromExternalTokenPayloadsResult,
  IAMAuthenticationConsumerInitiateData,
  IAMAuthenticationConsumerInitiateOptions,
  IAMAuthenticationConsumerInitiateResult,
  IAMAuthenticationConsumerRefreshExternalAccessTokenData,
  IAMAuthenticationConsumerRefreshExternalAccessTokenResult,
  IAMAuthenticationConsumerVerifyExternalAccessTokenData,
  IAMAuthenticationConsumerVerifyExternalAccessTokenResult
} from './iam.authenticationConsumer.definitions.js';

/**
 * The base service for integrating authenticationServices via other Node-C Apps as a consumer.
 *
 * This service is intended to be extended by services that will be used in the consumer environment.
 */
export class IAMAuthenticationConsumerService<
  CompleteContext extends object,
  InitiateContext extends object
> extends IAMAuthenticationService<CompleteContext, InitiateContext> {
  constructor(serviceName: string) {
    super(serviceName);
    this.isLocal = false;
  }

  async complete(
    data: IAMAuthenticationConsumerCompleteData,
    options: IAMAuthenticationConsumerCompleteOptions<CompleteContext>
  ): Promise<IAMAuthenticationConsumerCompleteResult> {
    // calling the provider's completion step again would authenticate the user without a password
    const { initiateStepResult } = options;
    if (
      initiateStepResult &&
      'accessToken' in initiateStepResult &&
      initiateStepResult.accessToken
    ) {
      return initiateStepResult;
    }
    const responseData =
      await this.runRequest<IAMAuthenticationConsumerCompleteResult>(
        AppConfigDomainIAMAuthenticationStep.Complete,
        {
          auth: { ...data, type: this.serviceName },
          step: AppConfigDomainIAMAuthenticationStep.Complete,
          ...(options.contextIdentifierField
            ? {
                filters: {
                  [options.contextIdentifierField]:
                    options.context[
                      options.contextIdentifierField as keyof CompleteContext
                    ]
                }
              }
            : {})
        }
      );
    return {
      ...responseData,
      valid:
        typeof responseData.valid === 'undefined'
          ? Boolean(responseData.accessToken?.length)
          : responseData.valid
    };
  }

  /**
   * This config is intended for use by the consumer environment.
   *
   * User data from: provider
   *
   * Internal tokens from: provider
   *
   * External tokens from: provider
   *
   * Authentication happens in: provider
   */
  getUserAuthenticationConfig(): IAMAuthenticationConsumerGetUserAuthenticationConfigResult {
    const { configProvider, moduleName, serviceName } = this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { steps } = moduleConfig.authServiceSettings![serviceName];
    const defaultConfig: IAMAuthenticationConsumerGetUserAuthenticationConfigResult =
      {
        // this step just extracts the user data from the returned data and saves it in the consumer environment,
        // together with the tokens
        [AppConfigDomainIAMAuthenticationStep.Complete]: {
          authReturnsTokens: true,
          decodeReturnedTokens: true,
          findUser: true,
          findUserBeforeAuth: false,
          findUserInExternalTokenPayloads: true,
          useReturnedTokens: true,
          useReturnedTokensAsLocal: true,
          validWithoutUser: false
        },
        // this step simply does nothing
        [AppConfigDomainIAMAuthenticationStep.Initiate]: {
          findUser: false,
          validWithoutUser: true
        }
      };
    return ld.merge(defaultConfig, steps);
  }

  // oxlint-disable-next-line eslint/require-await -- Abstract method.
  async getUserDataFromExternalTokenPayloads(
    data: IAMAuthenticationConsumerGetUserDataFromExternalTokenPayloadsData
  ): Promise<IAMAuthenticationConsumerGetUserDataFromExternalTokenPayloadsResult | null> {
    const { idTokenPayload } = data;
    if (!idTokenPayload?.data?.user) {
      return null;
    }
    return idTokenPayload.data
      .user as unknown as IAMAuthenticationConsumerGetUserDataFromExternalTokenPayloadsResult;
  }

  async initiate(
    data: IAMAuthenticationConsumerInitiateData,
    options: IAMAuthenticationConsumerInitiateOptions<InitiateContext>
  ): Promise<IAMAuthenticationConsumerInitiateResult> {
    const responseData = await this.runRequest<
      | IAMAuthenticationConsumerInitiateResult
      | IAMAuthenticationConsumerCompleteResult
    >(AppConfigDomainIAMAuthenticationStep.Initiate, {
      auth: { ...data, type: this.serviceName },
      step: AppConfigDomainIAMAuthenticationStep.Initiate,
      ...(options.contextIdentifierField
        ? {
            filters: {
              [options.contextIdentifierField]:
                options.context[
                  options.contextIdentifierField as keyof InitiateContext
                ]
            }
          }
        : {})
    });
    return {
      ...responseData,
      valid:
        typeof responseData.valid === 'undefined'
          ? 'accessToken' in responseData &&
            Boolean(responseData.accessToken?.length)
          : responseData.valid,
      ...('nextStepsRequired' in responseData && responseData.nextStepsRequired
        ? { mfaUsed: true, mfaValid: true }
        : { mfaUsed: false })
    };
  }

  protected async runRequest<ReturnData>(
    endpoint:
      | AppConfigDomainIAMAuthenticationStep
      | 'refreshExternalAccessToken',
    data: GenericObject
  ): Promise<ReturnData> {
    const { configProvider, logger, moduleName, serviceName } = this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const {
      apiKey,
      apiSecret,
      apiSecretHashingAlgorithm,
      baseUrl,
      ...configData
    } = moduleConfig.authServiceSettings![serviceName].nodeC!;
    const endpointMethod = configData[`${endpoint}EndpointMethod`];
    const endpointUri = configData[`${endpoint}Endpoint`];
    if (!baseUrl) {
      logger.error(`[${moduleName}][${serviceName}]: Base URL not configured.`);
      throw new ApplicationError('Authentication failed.');
    }
    if (!endpointUri) {
      logger.error(
        `[${moduleName}][${serviceName}]: Endpoint URI for "${endpoint}" not configured.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    if (!endpointMethod) {
      logger.error(
        `[${moduleName}][${serviceName}]: Endpoint method for "${endpoint}" not configured.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    const { data: responseData, hasError } = await httpRequest<ReturnData>(
      `${baseUrl}${endpointUri}`,
      {
        apiKey,
        apiSecret,
        apiSecretHashingAlgorithm,
        isJSON: true,
        method: endpointMethod,
        ...(endpointMethod === HttpMethod.GET
          ? { query: data }
          : { body: data })
      }
    );
    if (hasError || !responseData) {
      logger.error(
        `[${moduleName}][${serviceName}]: Endpoint ${endpointUri} failed.`,
        responseData
      );
      throw new ApplicationError('Authentication failed.');
    }
    return responseData;
  }

  async refreshExternalAccessToken(
    data: IAMAuthenticationConsumerRefreshExternalAccessTokenData
  ): Promise<IAMAuthenticationConsumerRefreshExternalAccessTokenResult> {
    const { logger, moduleName, serviceName } = this;
    const result =
      await this.runRequest<IAMAuthenticationConsumerRefreshExternalAccessTokenResult>(
        'refreshExternalAccessToken',
        data
      );
    // the provider deletes the tokens that it replaces, so the old ones can't stand in for missing new ones
    if (!result.newAccessToken || !result.newRefreshToken) {
      logger.error(
        `[${moduleName}][${serviceName}]: The provider returned no new access or refresh token.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    return result;
  }

  async verifyExternalAccessToken(
    data: IAMAuthenticationConsumerVerifyExternalAccessTokenData
  ): Promise<IAMAuthenticationConsumerVerifyExternalAccessTokenResult> {
    const { configProvider, moduleName, serviceName } = this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { content, error } = await this.verifyToken(data.accessToken, {
      secret:
        moduleConfig.authServiceSettings![serviceName].nodeC
          ?.providerJwtAccessSecret
    });
    return { accessTokenPayload: content, error };
  }
}
