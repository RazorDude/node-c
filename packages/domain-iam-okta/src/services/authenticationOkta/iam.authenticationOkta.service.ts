/* oxlint-disable eslint/require-await -- Abstract methods. */

import {
  AppConfigDomainIAM,
  AppConfigDomainIAMAuthenticationStep
} from '@node-c/core';
import { IAMAuthenticationOAuth2Service } from '@node-c/domain-iam';

import ld from 'lodash';

import {
  IAMAuthenticationOktaCompleteData,
  IAMAuthenticationOktaCompleteOptions,
  IAMAuthenticationOktaCompleteResult,
  IAMAuthenticationOktaGetUserAuthenticationConfigResult,
  IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsData,
  IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult,
  IAMAuthenticationOktaInitiateData,
  IAMAuthenticationOktaInitiateOptions,
  IAMAuthenticationOktaInitiateResult,
  IAMAuthenticationOktaRefreshExternalAccessTokenData,
  IAMAuthenticationOktaRefreshExternalAccessTokenResult
} from './iam.authenticationOkta.definitions.js';

/**
 * A service for integrating Okta OIDC auth. It extends the Domain-IAM-OAuth2.
 */
export class IAMAuthenticationOktaService<
  CompleteContext extends object,
  InitiateContext extends object
> extends IAMAuthenticationOAuth2Service<CompleteContext, InitiateContext> {
  async complete(
    data: IAMAuthenticationOktaCompleteData,
    options: IAMAuthenticationOktaCompleteOptions<CompleteContext>
  ): Promise<IAMAuthenticationOktaCompleteResult> {
    return super.complete(
      data,
      options
    ) as Promise<IAMAuthenticationOktaCompleteResult>;
  }

  async getUserDataFromExternalTokenPayloads(
    data: IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsData
  ): Promise<IAMAuthenticationOktaGetUserDataFromExternalTokenPayloadsResult | null> {
    const user = data.userData?.data?.user;
    if (!user || (!user.email && !user.name)) {
      return null;
    }
    const nameData = user.name ? user.name.split(' ') : [];
    return {
      email: user.email,
      firstName: nameData[0],
      lastName: nameData[nameData.length - 1]
    };
  }

  // Okta Auth via OIDC
  getUserAuthenticationConfig(): IAMAuthenticationOktaGetUserAuthenticationConfigResult {
    const { configProvider, moduleName, serviceName } = this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { steps } = moduleConfig.authServiceSettings![serviceName];
    const defaultConfig: IAMAuthenticationOktaGetUserAuthenticationConfigResult =
      {
        [AppConfigDomainIAMAuthenticationStep.Complete]: {
          authReturnsTokens: true,
          cache: {
            settings: {
              cacheFieldName: 'state',
              inputFieldName: 'data.state'
            },
            use: {
              data: { overwrite: true, use: true }
            }
          },
          createUser: true,
          decodeReturnedTokens: true,
          findUser: true,
          findUserBeforeAuth: false,
          findUserInAuthResultBy: {
            userFieldName: 'email',
            resultFieldName: 'userData.data.user.email'
          },
          useReturnedTokens: true,
          validWithoutUser: false
        },
        [AppConfigDomainIAMAuthenticationStep.Initiate]: {
          cache: {
            populate: {
              data: [
                {
                  cacheFieldName: 'codeVerifier',
                  inputFieldName: 'result.codeVerifier'
                },
                {
                  cacheFieldName: 'redirectUri',
                  inputFieldName: 'result.redirectUri'
                }
              ]
            },
            settings: {
              cacheFieldName: 'state',
              inputFieldName: 'result.state'
            }
          },
          findUser: false,
          stepResultPublicFields: ['authorizationCodeRequestURL'],
          validWithoutUser: true
        }
      };
    return ld.merge(defaultConfig, steps);
  }

  async initiate(
    data: IAMAuthenticationOktaInitiateData,
    options: IAMAuthenticationOktaInitiateOptions<InitiateContext>
  ): Promise<IAMAuthenticationOktaInitiateResult> {
    return super.initiate(data, {
      ...options,
      generateNonce: true,
      withPCKE: true
    }) as Promise<IAMAuthenticationOktaInitiateResult>;
  }

  async refreshExternalAccessToken(
    data: IAMAuthenticationOktaRefreshExternalAccessTokenData
  ): Promise<IAMAuthenticationOktaRefreshExternalAccessTokenResult> {
    return super.refreshExternalAccessToken(data);
  }
}
