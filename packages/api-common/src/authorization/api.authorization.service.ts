import { Inject, Injectable, Optional } from '@nestjs/common';

import {
  AppConfigCommonAPIHTTP,
  ConfigProviderService,
  LoggerService,
  Constants as NodeCCoreConstants
} from '@node-c/core';
import {
  IAMAuthenticationManagerService,
  IAMAuthenticationManagerUserTokenEnityFields,
  IAMAuthenticationManagerUserTokenUserIdentifier,
  IAMAuthorizationService
} from '@node-c/domain-iam';

import {
  APIAuthorizationErrorType,
  APIAuthorizationResult,
  APIAuthorizationTokens
} from './api.authorization.definitions.js';

import { Constants } from '../common/definitions/common.constants.js';

@Injectable()
export class APIAuthorizationService {
  @Optional()
  @Inject(Constants.API_MODULE_AUTHENTICATION_MANAGER_SERVICE)
  protected authenticationManager?: IAMAuthenticationManagerService<object>;
  @Optional()
  @Inject(Constants.API_MODULE_AUTHORIZATION_SERVICE)
  protected authorizationService?: IAMAuthorizationService;
  @Inject(ConfigProviderService)
  protected configProvider: ConfigProviderService;
  @Inject(LoggerService)
  protected logger: LoggerService;
  @Inject(NodeCCoreConstants.API_MODULE_NAME)
  protected moduleName: string;

  async authorizeTokens(
    tokens: APIAuthorizationTokens
  ): Promise<APIAuthorizationResult> {
    const {
      authenticationManager,
      authorizationService,
      configProvider,
      moduleName
    } = this;
    if (!authorizationService) {
      this.logger.error(
        `[${moduleName}][APIAuthorizationService]: No authorizationService set up.`
      );
      return { error: APIAuthorizationErrorType.AuthMissing, newTokens: {} };
    }
    const { newAccessToken, newIdToken, newRefreshToken, tokenContent, valid } =
      await authorizationService.authorizeBearer<IAMAuthenticationManagerUserTokenEnityFields>(
        { authToken: tokens.accessToken, refreshToken: tokens.refreshToken },
        {
          identifierDataField: authenticationManager
            ? IAMAuthenticationManagerUserTokenUserIdentifier.FieldName
            : undefined
        }
      );
    if (!valid) {
      return { error: APIAuthorizationErrorType.AuthInvalid, newTokens: {} };
    }
    const newTokens: APIAuthorizationTokens = {
      accessToken: newAccessToken,
      idToken: newIdToken,
      refreshToken: newRefreshToken
    };
    const tokenUserId = tokenContent?.data?.userId;
    const userId =
      typeof tokenUserId === 'number' || typeof tokenUserId === 'string'
        ? tokenUserId
        : undefined;
    if (!authenticationManager) {
      return { newTokens, userId };
    }
    const {
      localSearchForUsersEnabledOnAuthorization
    }: AppConfigCommonAPIHTTP = configProvider.config.api[moduleName] || {};
    const { errorCode, user } = await authenticationManager.getAuthorizedUser(
      tokenContent,
      { localSearchEnabled: localSearchForUsersEnabledOnAuthorization }
    );
    if (errorCode) {
      return {
        error: APIAuthorizationErrorType.AuthInvalid,
        errorCode,
        newTokens: {}
      };
    }
    return { newTokens, user, userId };
  }
}
