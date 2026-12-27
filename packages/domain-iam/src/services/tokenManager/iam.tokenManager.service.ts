import crypto from 'node:crypto';

import { Inject } from '@nestjs/common';

import {
  AppConfigDomainIAM,
  AppConfigDomainIAMAuthenticationStep,
  ApplicationError,
  ConfigProviderService,
  Constants as CoreConstants,
  DataEntityService,
  DataOrderByDirection,
  DataSaveOnConflict,
  DomainCreatePrivateOptions,
  DomainCreateResult,
  DomainEntityService,
  GenericObject,
  LoggerService,
  setNested
} from '@node-c/core';

import jwt from 'jsonwebtoken';
import ld from 'lodash';

import { Constants } from '../../common/definitions/common.constants.js';
import {
  IAMAuthenticationRefreshExternalAccessTokenResult,
  IAMAuthenticationType
} from '../authentication/iam.authentication.definitions.js';
import { IAMAuthenticationService } from '../authentication/iam.authentication.service.js';
import { IAMAuthenticationOAuth2Service } from '../authenticationOAuth2/iam.authenticationOAuth2.service.js';
import { IAMAuthenticationUserLocalService } from '../authenticationUserLocal/iam.authenticationUserLocal.service.js';

import {
  DecodedTokenContent,
  TokenEntity,
  TokenManagerCreateData,
  TokenManagerCreateOptions,
  TokenManagerVerifyResult,
  TokenType,
  VerifyAccessTokenOptions,
  VerifyAccessTokenReturnData,
  VerifyAccessTokenState
} from './iam.tokenManager.definitions.js';

/**
 * Service for managing local access and refresh JWTs.
 */
export class IAMTokenManagerService<TokenEntityFields extends object> {
  protected noRenewalState: VerifyAccessTokenState = {
    externalRenewEnabled: false,
    renewEnabled: false,
    throwError: true
  };
  protected purgeOnContentChangeTokenTypes: GenericObject<boolean | undefined> =
    { [TokenType.Id]: true };
  @Inject(ConfigProviderService)
  protected configProvider: ConfigProviderService;
  @Inject(LoggerService)
  protected logger: LoggerService;
  @Inject(CoreConstants.DOMAIN_MODULE_NAME)
  protected moduleName: string;

  constructor(
    protected authServices: {
      [IAMAuthenticationType.OAuth2]?: IAMAuthenticationOAuth2Service<
        object,
        object
      >;
      [IAMAuthenticationType.UserLocal]?: IAMAuthenticationUserLocalService<
        object,
        object
      >;
    } & { [serviceName: string]: IAMAuthenticationService<object, object> },
    public domainTokensEntityService?: DomainEntityService<
      TokenEntity<TokenEntityFields>,
      DataEntityService<TokenEntity<TokenEntityFields>>
    >
  ) {}

  protected async checkTokenExistsLocally(data: {
    identifierDataField?: string;
    sourceData?: object;
    token: string;
    type: TokenType;
  }): Promise<VerifyAccessTokenState> {
    const { configProvider, moduleName } = this;
    const { checkAccessTokenExistenceLocally } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { identifierDataField, sourceData, token, type } = data;
    const noErrorState = { ...this.noRenewalState, throwError: false };
    if (!checkAccessTokenExistenceLocally) {
      return noErrorState;
    }
    if (!identifierDataField) {
      return {
        ...this.noRenewalState,
        errorMessageToLog:
          'The identifierDataField is required when checkAccessTokenExistenceLocally is set to true.'
      };
    }
    if (!sourceData) {
      return {
        ...this.noRenewalState,
        errorMessageToLog:
          'The token data is required when checkAccessTokenExistenceLocally is set to true.'
      };
    }
    const tokenResult = await this.getTokensEntityService().findOne({
      filters: {
        [identifierDataField]: ld.get(sourceData, identifierDataField),
        token,
        type
      }
    });
    if (tokenResult.result) {
      return noErrorState;
    }
    return {
      ...this.noRenewalState,
      errorMessageToLog: `The ${type} token was not found locally.`
    };
  }

  async create(
    data: TokenManagerCreateData<TokenEntityFields>,
    options: TokenManagerCreateOptions
  ): Promise<DomainCreateResult<TokenEntity<TokenEntityFields>>> {
    const { configProvider, logger, moduleName } = this;
    const {
      jwtAudience = moduleName,
      purgeOldFromData: purgeOldFromDataByDefault = true
    } = configProvider.config.domain[moduleName] as AppConfigDomainIAM;
    const { type, ...tokenData } = data;
    const {
      expiresInMinutes,
      identifierDataField,
      persist,
      purgeOldFromData = purgeOldFromDataByDefault,
      tokenContentOnlyFields,
      useExternalTokenAsLocal
    } = options;
    const { expiresIn, secret } = this.getSignSettings(type, expiresInMinutes);
    const signOptions: jwt.SignOptions = expiresIn ? { expiresIn } : {};
    let token: string;
    if (useExternalTokenAsLocal) {
      if (!data.externalToken) {
        throw new ApplicationError(
          '[TokenManager.create]: An externalToken is required when useExternalTokenAsLocal is set to true.'
        );
      }
      token = data.externalToken;
    } else {
      token = await new Promise<string>((resolve, reject) => {
        jwt.sign(
          {
            aud: jwtAudience,
            data,
            iss: moduleName,
            // without a unique id, a token signed in the same second as the one that it replaces is identical to it
            jti: crypto.randomUUIDv7()
          },
          secret,
          signOptions,
          (err, signedToken) => {
            if (err) {
              logger.error(err);
              reject(new ApplicationError('Failed to sign token.'));
              return;
            }
            resolve(signedToken as string);
          }
        );
      });
    }
    const objectToSave = {
      ...tokenData,
      token,
      type
    } as TokenEntity<TokenEntityFields>;
    if (tokenContentOnlyFields?.length) {
      tokenContentOnlyFields.forEach((fieldName) => {
        setNested(objectToSave, fieldName, undefined, {
          removeNestedFieldEscapeSign: true
        });
      });
    }
    // save the token in the data system of choice
    if (persist) {
      const tokensEntityService = this.getTokensEntityService();
      if (
        identifierDataField &&
        (purgeOldFromData ||
          (this.purgeOnContentChangeTokenTypes[type] &&
            (await this.hasIdTokenContentChanged({
              identifierDataField,
              tokenData: data
            }))))
      ) {
        await this.deleteStoredTokensByIdentifier({
          filters: { type },
          identifierDataField,
          sourceData: data
        });
      }
      // with useExternalTokenAsLocal, the token is the provider's, which can already be stored
      await tokensEntityService.create<{ onConflict: DataSaveOnConflict }>(
        objectToSave,
        { onConflict: DataSaveOnConflict.Update },
        {
          ttl: options.ttl || signOptions.expiresIn
        } as DomainCreatePrivateOptions
      );
    }
    return { result: objectToSave };
  }

  protected async deleteStoredTokensByIdentifier(data: {
    filters: GenericObject;
    identifierDataField: string;
    sourceData: unknown;
  }): Promise<void> {
    const { filters, identifierDataField, sourceData } = data;
    const tokensEntityService = this.getTokensEntityService();
    const identifierValue = ld.get(sourceData, identifierDataField);
    if (
      typeof identifierValue === 'undefined' ||
      typeof identifierValue === 'object'
    ) {
      return;
    }
    await tokensEntityService.delete(
      {
        filters: { [identifierDataField]: identifierValue, ...filters }
      },
      { requirePrimaryKeys: true }
    );
  }

  protected async findLastStoredIdToken(data: {
    identifierDataField: string;
    identifierValue: unknown;
  }): Promise<TokenEntity<TokenEntityFields> | undefined> {
    const { identifierDataField, identifierValue } = data;
    const {
      result: { items }
    } = await this.getTokensEntityService().find({
      filters: { [identifierDataField]: identifierValue, type: TokenType.Id },
      findAll: true,
      orderBy: { createdAt: DataOrderByDirection.Desc }
    });
    return items[0];
  }

  protected getSignSettings(
    type: TokenType,
    expiresInMinutes: number | undefined
  ): { expiresIn?: number; secret: string } {
    const { configProvider, moduleName } = this;
    const {
      accessTokenExpiryTimeInMinutes,
      jwtAccessSecret,
      jwtIdSecret,
      jwtRefreshSecret,
      refreshTokenExpiryTimeInHours
    } = configProvider.config.domain[moduleName] as AppConfigDomainIAM;
    const refreshTokenExpiryTimeInMinutes =
      refreshTokenExpiryTimeInHours &&
      refreshTokenExpiryTimeInHours * Constants.MINUTES_IN_AN_HOUR;
    const settingsByType: Record<
      TokenType,
      { defaultExpiresInMinutes?: number; secret: string }
    > = {
      [TokenType.Access]: {
        defaultExpiresInMinutes: accessTokenExpiryTimeInMinutes,
        secret: jwtAccessSecret
      },
      // id tokens intentionally use the refreshTokenExpiryTimeInHours
      [TokenType.Id]: {
        defaultExpiresInMinutes: refreshTokenExpiryTimeInMinutes,
        secret: jwtIdSecret
      },
      [TokenType.Refresh]: {
        defaultExpiresInMinutes: refreshTokenExpiryTimeInMinutes,
        secret: jwtRefreshSecret
      }
    };
    const settings = settingsByType[type];
    const actualExpiresInMinutes =
      expiresInMinutes || settings.defaultExpiresInMinutes;
    return {
      expiresIn: actualExpiresInMinutes
        ? actualExpiresInMinutes * Constants.SECONDS_IN_A_MINUTE
        : undefined,
      secret: settings.secret
    };
  }

  protected getTokensEntityService(): DomainEntityService<
    TokenEntity<TokenEntityFields>,
    DataEntityService<TokenEntity<TokenEntityFields>>
  > {
    const { domainTokensEntityService, moduleName } = this;
    if (!domainTokensEntityService) {
      throw new ApplicationError(
        `[${moduleName}][TokenManager] domainTokensEntityService not configured.`
      );
    }
    return domainTokensEntityService;
  }

  protected async hasIdTokenContentChanged(data: {
    identifierDataField: string;
    tokenData: TokenManagerCreateData<TokenEntityFields>;
  }): Promise<boolean> {
    const { configProvider, moduleName } = this;
    const { identifierDataField, tokenData } = data;
    const lastIdToken = await this.findLastStoredIdToken({
      identifierDataField,
      identifierValue: ld.get(tokenData, identifierDataField)
    });
    if (!lastIdToken) {
      return false;
    }
    const { jwtIdSecret } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { content } = await this.verify(lastIdToken.token, jwtIdSecret);
    // the stored content went through JSON, and the access token of an id token changes on every login and renewal
    const newContent: GenericObject = JSON.parse(JSON.stringify(tokenData));
    return !ld.isEqual(
      ld.omit(content?.data, 'accessToken'),
      ld.omit(newContent, 'accessToken')
    );
  }

  protected async isExternalAccessTokenExpired(
    content?: DecodedTokenContent<TokenEntityFields>
  ): Promise<boolean> {
    const { authServices, configProvider, moduleName } = this;
    const { authServiceSettings } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const tokenPayload = content?.data;
    const authServiceName = tokenPayload?.authService;
    if (
      !tokenPayload?.externalToken ||
      !authServiceName ||
      !authServiceSettings?.[authServiceName]?.processExternalTokensOnVerify
    ) {
      return false;
    }
    if (!Object.hasOwn(authServices, authServiceName)) {
      throw new ApplicationError(
        `[IAMTokenManagerService.verifyAccessToken]: Auth service ${authServiceName} not configured.`
      );
    }
    const { error } = await authServices[
      authServiceName
    ].verifyExternalAccessToken({
      accessToken: tokenPayload.externalToken
    });
    return Boolean(error);
  }

  protected async mergeIdTokenContent(data: {
    content: DecodedTokenContent<TokenEntityFields>;
    identifierDataField?: string;
    renewEnabled: boolean;
  }): Promise<{
    content: DecodedTokenContent<TokenEntityFields>;
    idToken?: string;
    idTokenContent?: DecodedTokenContent<TokenEntityFields>;
    identifierValue?: unknown;
  }> {
    const { configProvider, moduleName } = this;
    const { content, identifierDataField, renewEnabled } = data;
    if (!identifierDataField) {
      return { content };
    }
    const identifierValue = ld.get(content.data, identifierDataField);
    const idToken = await this.findLastStoredIdToken({
      identifierDataField,
      identifierValue
    });
    if (!idToken) {
      return { content, identifierValue };
    }
    const { jwtIdSecret } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const idTokenData = await this.verify(idToken.token, jwtIdSecret);
    if (idTokenData.error && !renewEnabled) {
      this.logger.error(idTokenData.error);
      throw new ApplicationError('Invalid or expired id token.');
    }
    if (!idTokenData.content) {
      return { content, identifierValue };
    }
    return {
      content: ld.merge({}, content, idTokenData.content),
      idToken: idToken.token,
      idTokenContent: idTokenData.content,
      identifierValue
    };
  }

  protected async prepareTokenRenewal(data: {
    content?: DecodedTokenContent<TokenEntityFields>;
    internalAccessTokenExpired: boolean;
    externalAccessTokenExpired: boolean;
    options: VerifyAccessTokenOptions;
    token: string;
  }): Promise<VerifyAccessTokenState> {
    const {
      content,
      externalAccessTokenExpired,
      internalAccessTokenExpired,
      options,
      token
    } = data;
    const {
      accessTokenDataRefreshTokenField,
      deleteFromStoreIfExpired,
      identifierDataField,
      refreshToken
    } = options;
    // renewal is only possible if the necessary data is present
    if (!identifierDataField || !content?.data) {
      return {
        ...this.noRenewalState,
        errorMessageToLog: internalAccessTokenExpired
          ? '[IAMTokenManagerService.verify]: Internal access token expired.'
          : '[IAMTokenManagerService.verify]: External access token expired.'
      };
    }
    // no renewal - delete from store if enabled and prepare to throw an error
    if (!refreshToken || !accessTokenDataRefreshTokenField) {
      if (deleteFromStoreIfExpired) {
        await this.deleteStoredTokensByIdentifier({
          filters: { token, type: TokenType.Access },
          identifierDataField,
          sourceData: content.data
        });
      }
      return {
        ...this.noRenewalState,
        errorMessageToLog:
          '[IAMTokenManagerService.verifyAccessToken]: Access token expired & no refresh token data present or configured.'
      };
    }
    const refreshTokenState = await this.verifyRefreshTokenForRenewal({
      accessTokenData: content.data,
      accessTokenDataRefreshTokenField,
      deleteFromStoreIfExpired,
      identifierDataField,
      refreshToken
    });
    // external token renewal preparation
    if (!externalAccessTokenExpired || refreshTokenState.throwError) {
      return refreshTokenState;
    }
    if (refreshTokenState.refreshTokenContent?.data?.externalToken) {
      return {
        ...refreshTokenState,
        externalRenewEnabled: true,
        renewEnabled: true,
        throwError: false
      };
    }
    return {
      ...refreshTokenState,
      errorMessageToLog:
        '[IAMTokenManagerService.verifyAccessToken]: Missing external refresh token.',
      renewEnabled: false,
      throwError: true
    };
  }

  protected async renewExternalAccessToken(data: {
    content: DecodedTokenContent<TokenEntityFields>;
    errorMessageToLog: unknown;
    identifierDataField?: string;
    refreshToken?: string;
    refreshTokenContent?: DecodedTokenContent<object>;
    token: string;
  }): Promise<{
    externalAccessToken?: string;
    externalRefreshToken?: string;
    useReturnedTokensAsLocal?: boolean;
  }> {
    const {
      content,
      errorMessageToLog,
      identifierDataField,
      refreshToken: internalRefreshToken,
      refreshTokenContent,
      token
    } = data;
    const authServiceName = content.data?.authService;
    if (!authServiceName) {
      this.logger.error(errorMessageToLog);
      throw new ApplicationError('Expired access token.');
    }
    const authService = this.authServices[authServiceName];
    const useReturnedTokensAsLocal =
      authService.getUserAuthenticationConfig()[
        AppConfigDomainIAMAuthenticationStep.Complete
      ]?.useReturnedTokensAsLocal;
    // the local tokens of an auth service that uses the provider's tokens as local are the external ones
    const accessToken = useReturnedTokensAsLocal
      ? token
      : content.data?.externalToken;
    const refreshToken = useReturnedTokensAsLocal
      ? internalRefreshToken
      : refreshTokenContent?.data?.externalToken;
    if (!accessToken || !refreshToken) {
      this.logger.error(errorMessageToLog);
      throw new ApplicationError('Expired access token.');
    }
    let externalAccessTokenRenewalResult: IAMAuthenticationRefreshExternalAccessTokenResult =
      {};
    let renewalError: unknown;
    // the consumer services throw when the provider app refuses the renewal, instead of returning an error
    try {
      externalAccessTokenRenewalResult =
        await authService.refreshExternalAccessToken({
          accessToken,
          refreshToken
        });
      renewalError = externalAccessTokenRenewalResult.error;
    } catch (err) {
      renewalError = err;
    }
    if (renewalError) {
      // both tokens carry the external tokens that the provider no longer accepts
      if (identifierDataField) {
        await this.deleteStoredTokensByIdentifier({
          filters: { token, type: TokenType.Access },
          identifierDataField,
          sourceData: content.data
        });
        if (internalRefreshToken) {
          await this.deleteStoredTokensByIdentifier({
            filters: { token: internalRefreshToken, type: TokenType.Refresh },
            identifierDataField,
            sourceData: content.data
          });
        }
      }
      this.logger.error(renewalError, errorMessageToLog);
      throw new ApplicationError('Expired access token.');
    }
    return {
      externalAccessToken: externalAccessTokenRenewalResult.newAccessToken,
      externalRefreshToken: externalAccessTokenRenewalResult.newRefreshToken,
      useReturnedTokensAsLocal
    };
  }

  protected async renewIdToken(data: {
    identifierDataField?: string;
    identifierValue: unknown;
    idTokenContent?: DecodedTokenContent<TokenEntityFields>;
    newAccessToken: string;
    newAccessTokenExpiresInMinutes?: number;
    replacedIdToken?: string;
  }): Promise<string | undefined> {
    const {
      identifierDataField,
      identifierValue,
      idTokenContent,
      newAccessToken,
      newAccessTokenExpiresInMinutes,
      replacedIdToken
    } = data;
    if (!idTokenContent?.data || !identifierDataField) {
      return undefined;
    }
    // the primary key fields of the token store (the identifier field and the type) must be saved with the token
    const idTokenContentOnlyFields = ['accessToken'];
    const idTokenFieldNames = Object.keys(idTokenContent.data);
    for (const i in idTokenFieldNames) {
      const fieldName = idTokenFieldNames[i];
      if (fieldName !== identifierDataField && fieldName !== 'type') {
        idTokenContentOnlyFields.push(fieldName);
      }
    }
    const { result } = await this.create(
      {
        ...idTokenContent.data,
        accessToken: newAccessToken,
        type: TokenType.Id,
        [identifierDataField]: identifierValue
      } as TokenManagerCreateData<TokenEntityFields>,
      {
        expiresInMinutes: newAccessTokenExpiresInMinutes,
        identifierDataField,
        persist: true,
        tokenContentOnlyFields: idTokenContentOnlyFields
      }
    );
    // the replaced id token is deleted after the new one is created, because create compares their content
    if (replacedIdToken) {
      await this.deleteStoredTokensByIdentifier({
        filters: { token: replacedIdToken, type: TokenType.Id },
        identifierDataField,
        sourceData: { [identifierDataField]: identifierValue }
      });
    }
    return result.token;
  }

  protected async renewTokens(data: {
    content: DecodedTokenContent<TokenEntityFields>;
    identifierValue: unknown;
    idToken?: string;
    idTokenContent?: DecodedTokenContent<TokenEntityFields>;
    options: VerifyAccessTokenOptions;
    state: VerifyAccessTokenState;
    token: string;
  }): Promise<{
    newAccessToken: string;
    newIdToken?: string;
    newRefreshToken: string;
  }> {
    const { configProvider, moduleName } = this;
    const { purgeOldFromData = true } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const {
      content,
      identifierValue,
      idToken,
      idTokenContent,
      options,
      state,
      token
    } = data;
    const {
      accessTokenDataRefreshTokenField,
      identifierDataField,
      newAccessTokenExpiresInMinutes,
      persistNewToken,
      purgeStoreOnRenew = purgeOldFromData,
      refreshToken
    } = options;
    const { errorMessageToLog, externalRenewEnabled, refreshTokenContent } =
      state;
    const tokenData: TokenManagerCreateData<GenericObject<unknown>> = {
      ...content.data,
      type: TokenType.Access
    };
    const refreshTokenData: TokenManagerCreateData<GenericObject<unknown>> = {
      ...refreshTokenContent?.data,
      type: TokenType.Refresh
    };
    const authServiceName = content.data?.authService;
    let useExternalTokenAsLocal: boolean | undefined;
    // tokens that are the provider's own can only be renewed by the provider, whichever of them expired
    if (
      externalRenewEnabled ||
      (authServiceName &&
        this.authServices[authServiceName].getUserAuthenticationConfig()[
          AppConfigDomainIAMAuthenticationStep.Complete
        ]?.useReturnedTokensAsLocal)
    ) {
      const {
        externalAccessToken,
        externalRefreshToken,
        useReturnedTokensAsLocal
      } = await this.renewExternalAccessToken({
        content,
        errorMessageToLog,
        identifierDataField,
        refreshToken,
        refreshTokenContent,
        token
      });
      tokenData.externalToken = externalAccessToken;
      if (externalRefreshToken) {
        refreshTokenData.externalToken = externalRefreshToken;
      }
      useExternalTokenAsLocal = useReturnedTokensAsLocal;
    }
    const createOptions = {
      expiresInMinutes: newAccessTokenExpiresInMinutes,
      identifierDataField,
      persist: persistNewToken,
      purgeOldFromData: purgeStoreOnRenew,
      useExternalTokenAsLocal
    };
    // the refresh token comes first, because the new access token must carry the new refresh token, as at login
    const { result: refreshTokenResult } = await this.create(
      refreshTokenData as TokenManagerCreateData<TokenEntityFields>,
      { ...createOptions, tokenContentOnlyFields: ['externalToken'] }
    );
    if (accessTokenDataRefreshTokenField) {
      tokenData[accessTokenDataRefreshTokenField] = refreshTokenResult.token;
    }
    const { result } = await this.create(
      tokenData as TokenManagerCreateData<TokenEntityFields>,
      { ...createOptions, tokenContentOnlyFields: ['externalToken'] }
    );
    const newAccessToken = result.token;
    // without purging, the user's other sessions keep their tokens, so only the replaced ones are deleted
    if (persistNewToken && !purgeStoreOnRenew && identifierDataField) {
      await this.deleteStoredTokensByIdentifier({
        filters: { token, type: TokenType.Access },
        identifierDataField,
        sourceData: content.data
      });
      if (refreshToken) {
        await this.deleteStoredTokensByIdentifier({
          filters: { token: refreshToken, type: TokenType.Refresh },
          identifierDataField,
          sourceData: content.data
        });
      }
    }
    return {
      newAccessToken,
      newIdToken: await this.renewIdToken({
        identifierDataField,
        identifierValue,
        idTokenContent,
        newAccessToken,
        newAccessTokenExpiresInMinutes,
        replacedIdToken: idToken
      }),
      newRefreshToken: refreshTokenResult.token
    };
  }

  protected verify(
    token: string,
    secret: string
  ): Promise<TokenManagerVerifyResult<TokenEntityFields>> {
    const { configProvider, moduleName } = this;
    const { jwtAcceptedAudiences = [], jwtAudience = moduleName } =
      configProvider.config.domain[moduleName] as AppConfigDomainIAM;
    const audience: [string, ...string[]] = [
      jwtAudience,
      ...jwtAcceptedAudiences
    ];
    return new Promise<TokenManagerVerifyResult<TokenEntityFields>>(
      (resolve) => {
        jwt.verify(token, secret, { audience }, (err, decoded) => {
          if (err) {
            jwt.verify(
              token,
              secret,
              { audience, ignoreExpiration: true },
              (_newErr, decodedActual) => {
                resolve({
                  content:
                    decodedActual as DecodedTokenContent<TokenEntityFields>,
                  error: err
                });
              }
            );
            return;
          }
          resolve({
            content: decoded as DecodedTokenContent<TokenEntityFields>
          });
        });
      }
    );
  }

  async verifyAccessToken(
    token: string,
    options: VerifyAccessTokenOptions
  ): Promise<VerifyAccessTokenReturnData<TokenEntityFields>> {
    const { configProvider, logger, moduleName } = this;
    const { jwtAccessSecret } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { identifierDataField } = options;
    const { content, error } = await this.verify(token, jwtAccessSecret);
    const internalAccessTokenExpired =
      error instanceof Error && error.message === Constants.TOKEN_EXPIRED_ERROR;
    if (error && !internalAccessTokenExpired) {
      logger.error(error);
      throw new ApplicationError('Invalid access token.');
    }
    const externalAccessTokenExpired =
      await this.isExternalAccessTokenExpired(content);
    // check whether the local and/or external access tokens have expired, or whether the local one exists in the cache
    const state =
      internalAccessTokenExpired || externalAccessTokenExpired
        ? await this.prepareTokenRenewal({
            content,
            externalAccessTokenExpired,
            internalAccessTokenExpired,
            options,
            token
          })
        : await this.checkTokenExistsLocally({
            identifierDataField,
            sourceData: content?.data,
            token,
            type: TokenType.Access
          });
    if (state.throwError) {
      logger.error(state.errorMessageToLog);
      throw new ApplicationError('Expired access token.');
    }
    if (!content?.data) {
      return { content };
    }
    // find and decode the id token, and add its data to the content
    const idTokenData = await this.mergeIdTokenContent({
      content,
      identifierDataField,
      renewEnabled: state.renewEnabled
    });
    if (!state.renewEnabled) {
      return { content: idTokenData.content };
    }
    return {
      content: idTokenData.content,
      ...(await this.renewTokens({
        // the renewed access token gets only the access token's own data, without the merged id token content
        content,
        identifierValue: idTokenData.identifierValue,
        idToken: idTokenData.idToken,
        idTokenContent: idTokenData.idTokenContent,
        options,
        state,
        token
      }))
    };
  }

  protected async verifyRefreshTokenForRenewal(data: {
    accessTokenData: object;
    accessTokenDataRefreshTokenField: string;
    deleteFromStoreIfExpired?: boolean;
    identifierDataField: string;
    refreshToken: string;
  }): Promise<VerifyAccessTokenState> {
    const { configProvider, moduleName } = this;
    const { jwtRefreshSecret } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const {
      accessTokenData,
      accessTokenDataRefreshTokenField,
      deleteFromStoreIfExpired,
      identifierDataField,
      refreshToken
    } = data;
    const { content: refreshTokenContent, error: refreshTokenError } =
      await this.verify(refreshToken, jwtRefreshSecret);
    const state = { ...this.noRenewalState, refreshTokenContent };
    if (!refreshTokenContent) {
      return {
        ...state,
        errorMessageToLog:
          '[IAMTokenManagerService.verifyAccessToken]: Empty internal refresh token.'
      };
    }
    if (refreshTokenError) {
      // delete the refresh token from the store
      if (deleteFromStoreIfExpired) {
        await this.getTokensEntityService().delete(
          {
            filters: {
              [identifierDataField]: ld.get(
                accessTokenData,
                identifierDataField
              ),
              token: refreshToken,
              type: TokenType.Refresh
            }
          },
          { requirePrimaryKeys: true }
        );
      }
      return { ...state, errorMessageToLog: refreshTokenError };
    }
    if (
      ld.get(accessTokenData, accessTokenDataRefreshTokenField) !== refreshToken
    ) {
      return {
        ...state,
        errorMessageToLog:
          '[IAMTokenManagerService.verifyAccessToken]: Mismatched internal refresh token.'
      };
    }
    const refreshTokenStoreState = await this.checkTokenExistsLocally({
      identifierDataField,
      sourceData: accessTokenData,
      token: refreshToken,
      type: TokenType.Refresh
    });
    if (refreshTokenStoreState.throwError) {
      return {
        ...state,
        errorMessageToLog: refreshTokenStoreState.errorMessageToLog
      };
    }
    return { ...state, renewEnabled: true, throwError: false };
  }
}
