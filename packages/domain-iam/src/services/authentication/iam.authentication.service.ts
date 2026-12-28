/* oxlint-disable eslint/require-await -- Abstract methods. */
import { Inject } from '@nestjs/common';

import {
  AppConfigDomainIAM,
  ApplicationError,
  ConfigProviderService,
  Constants as CoreConstants,
  LoggerService
} from '@node-c/core';

import jwt from 'jsonwebtoken';

import { Constants } from '../../common/definitions/common.constants.js';

import {
  IAMAuthenticationCompleteData,
  IAMAuthenticationCompleteOptions,
  IAMAuthenticationCompleteResult,
  IAMAuthenticationGetPayloadsFromExternalTokensData,
  IAMAuthenticationGetPayloadsFromExternalTokensResult,
  IAMAuthenticationGetUserAuthenticationConfigResult,
  IAMAuthenticationGetUserDataFromExternalTokenPayloadsData,
  IAMAuthenticationGetUserDataFromExternalTokenPayloadsResult,
  IAMAuthenticationInitiateData,
  IAMAuthenticationInitiateOptions,
  IAMAuthenticationInitiateResult,
  IAMAuthenticationRefreshExternalAccessTokenData,
  IAMAuthenticationRefreshExternalAccessTokenResult,
  IAMAuthenticationVerifyExternalAccessTokenData,
  IAMAuthenticationVerifyExternalAccessTokenResult,
  IAMAuthenticationVerifyTokenOptions
} from './iam.authentication.definitions.js';

export abstract class IAMAuthenticationService<
  CompleteContext extends object,
  InitiateContext extends object
> {
  @Inject(ConfigProviderService)
  protected configProvider: ConfigProviderService;
  protected isLocal: boolean;
  @Inject(LoggerService)
  protected logger: LoggerService;
  @Inject(CoreConstants.DOMAIN_MODULE_NAME)
  protected moduleName: string;

  constructor(protected serviceName: string) {}

  /**
   * Step 2 of the authentication process. Mandatory.
   */
  abstract complete(
    data: IAMAuthenticationCompleteData,
    options: IAMAuthenticationCompleteOptions<CompleteContext>
  ): Promise<IAMAuthenticationCompleteResult>;

  abstract getUserAuthenticationConfig(): IAMAuthenticationGetUserAuthenticationConfigResult;

  /**
   * Method for decoding JWTs and returning their payloads.
   *
   * If the tokens aren't JWTs, other ways for retreiving the payloads can be implemented, such as the OAuth introspection endpoint.
   */
  async getPayloadsFromExternalTokens(
    data: IAMAuthenticationGetPayloadsFromExternalTokensData
  ): Promise<IAMAuthenticationGetPayloadsFromExternalTokensResult> {
    const { configProvider, logger, moduleName, serviceName } = this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { accessToken, idToken } = data;
    const nodeCSettings = moduleConfig.authServiceSettings![serviceName].nodeC;
    const returnData: IAMAuthenticationGetPayloadsFromExternalTokensResult = {};
    if (accessToken) {
      const { content: accessTokenPayload, error } = await this.verifyToken(
        accessToken,
        { secret: nodeCSettings?.providerJwtAccessSecret }
      );
      if (error) {
        logger.error(
          `[${moduleName}][${serviceName}]: Method "getPayloadsFromExternalTokens" has produced an error:`,
          error
        );
        throw new ApplicationError(
          `[${moduleName}][${serviceName}]: Error getting data from external tokens.`
        );
      }
      returnData.accessTokenPayload = accessTokenPayload;
    }
    if (idToken) {
      const { content: idTokenPayload, error } = await this.verifyToken<
        IAMAuthenticationGetPayloadsFromExternalTokensResult['userData']
      >(idToken, { secret: nodeCSettings?.providerJwtIdSecret });
      if (error) {
        logger.error(
          `[${moduleName}][${serviceName}]: Method "getPayloadsFromExternalTokens" has produced an error:`,
          error
        );
        throw new ApplicationError(
          `[${moduleName}][${serviceName}]: Error getting data from external tokens.`
        );
      }
      returnData.userData = idTokenPayload;
    }
    return returnData;
  }

  /**
   * Method for mapping token payload data, such as username and scopes, to local user data, such as email and roles.
   */
  async getUserDataFromExternalTokenPayloads(
    _data: IAMAuthenticationGetUserDataFromExternalTokenPayloadsData
  ): Promise<IAMAuthenticationGetUserDataFromExternalTokenPayloadsResult | null> {
    throw new ApplicationError(
      `[${this.moduleName}][IAMAuthenticationService]: Method "getUserDataFromExternalTokenPayloads" not implemented.`
    );
  }

  /**
   * The user fields with the service's secret data, which are removed from the user before it's returned to the client.
   */
  getUserSecretFields(): string[] {
    return [];
  }

  /**
   * Step 1 of the authentication process. Mandatory.
   */
  abstract initiate(
    data: IAMAuthenticationInitiateData,
    options: IAMAuthenticationInitiateOptions<InitiateContext>
  ): Promise<IAMAuthenticationInitiateResult>;

  async refreshExternalAccessToken(
    _data: IAMAuthenticationRefreshExternalAccessTokenData
  ): Promise<IAMAuthenticationRefreshExternalAccessTokenResult> {
    throw new ApplicationError(
      `[${this.moduleName}][IAMAuthenticationService]: Method "refreshExternalAccessToken" not implemented.`
    );
  }

  async verifyExternalAccessToken(
    _data: IAMAuthenticationVerifyExternalAccessTokenData
  ): Promise<IAMAuthenticationVerifyExternalAccessTokenResult> {
    throw new ApplicationError(
      `[${this.moduleName}][IAMAuthenticationService]: Method "verifyExternalAccessToken" not implemented.`
    );
  }

  async verifyToken<DecodedTokenContent = unknown>(
    token: string,
    options?: IAMAuthenticationVerifyTokenOptions
  ): Promise<{ content?: DecodedTokenContent; error?: unknown }> {
    const { audiences, issuer, secret } = options || {};
    let returnData: { content?: DecodedTokenContent; error?: unknown } = {};
    if (secret) {
      returnData = await new Promise<{
        content?: DecodedTokenContent;
        error?: unknown;
      }>((resolve) => {
        jwt.verify(token, secret, (err, decoded) => {
          if (err) {
            resolve({ content: decoded as DecodedTokenContent, error: err });
          }
          resolve({ content: decoded as DecodedTokenContent });
        });
      });
    } else {
      const tokenContent = jwt.decode(token) as DecodedTokenContent & {
        aud?: string;
        exp?: number;
        iss?: string;
      };
      if (tokenContent.exp) {
        // tokenContent.exp < new Date().valueOf()
        let currentTimeStamp = `${Date.now()}`;
        let expString = `${tokenContent.exp}`;
        if (expString.length < currentTimeStamp.length) {
          currentTimeStamp = currentTimeStamp.substring(0, expString.length);
        } else if (expString.length > currentTimeStamp.length) {
          expString = expString.substring(0, currentTimeStamp.length);
        }
        if (
          Number.parseInt(expString, 10) < Number.parseInt(currentTimeStamp, 10)
        ) {
          returnData.error = Constants.TOKEN_EXPIRED_ERROR;
        }
      }
      if (
        tokenContent.aud &&
        audiences &&
        !audiences.includes(tokenContent.aud)
      ) {
        returnData.error = Constants.TOKEN_MISMATCHED_AUDIENCES_ERROR;
      }
      if (tokenContent.iss && issuer && issuer !== tokenContent.iss) {
        returnData.error = Constants.TOKEN_MISMATCHED_ISSUER_ERROR;
      }
      returnData.content = tokenContent;
    }
    return returnData;
  }
}
