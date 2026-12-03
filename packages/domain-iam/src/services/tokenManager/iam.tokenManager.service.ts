import {
  AppConfigDomainIAM,
  ApplicationError,
  ConfigProviderService,
  DataEntityService,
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
import { IAMAuthenticationType } from '../authentication/iam.authentication.definitions.js';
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

  // oxlint-disable-next-line eslint/max-params -- DI in constructor.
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
    protected configProvider: ConfigProviderService,
    protected logger: LoggerService,
    protected moduleName: string,
    public domainTokensEntityService?: DomainEntityService<
      TokenEntity<TokenEntityFields>,
      DataEntityService<TokenEntity<TokenEntityFields>>
    >
  ) {}

  protected async checkAccessTokenExistsLocally(data: {
    content?: DecodedTokenContent<TokenEntityFields>;
    identifierDataField?: string;
    moduleConfig: AppConfigDomainIAM;
  }): Promise<VerifyAccessTokenState> {
    const { content, identifierDataField, moduleConfig } = data;
    const noErrorState = { ...this.noRenewalState, throwError: false };
    if (!moduleConfig.checkAccessTokenExistenceLocally) {
      return noErrorState;
    }
    if (!identifierDataField) {
      return {
        ...this.noRenewalState,
        errorMessageToLog:
          'The identifierDataField is required when checkAccessTokenExistenceLocally is set to true.'
      };
    }
    if (!content?.data) {
      return {
        ...this.noRenewalState,
        errorMessageToLog:
          'Content.data is required when checkAccessTokenExistenceLocally is set to true.'
      };
    }
    const accessTokenResult = await this.getTokensEntityService().findOne({
      filters: {
        [identifierDataField]: ld.get(content.data, identifierDataField),
        type: TokenType.Access
      }
    });
    if (accessTokenResult.result) {
      return noErrorState;
    }
    return {
      ...this.noRenewalState,
      errorMessageToLog: 'Access token not found locally.'
    };
  }

  // TODO: issuer and audience
  async create(
    data: TokenManagerCreateData<TokenEntityFields>,
    options: TokenManagerCreateOptions
  ): Promise<DomainCreateResult<TokenEntity<TokenEntityFields>>> {
    const { configProvider, logger, moduleName } = this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { type, ...tokenData } = data;
    const {
      expiresInMinutes,
      identifierDataField,
      persist,
      purgeOldFromData,
      tokenContentOnlyFields,
      useExternalTokenAsLocal
    } = options;
    const { expiresIn, secret } = this.getSignSettings(
      type,
      expiresInMinutes,
      moduleConfig
    );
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
          { /*aud: moduleName,*/ data, iss: moduleName },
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
    // TODO: multi-data isn't handled well here (or, actually, at all)
    if (persist) {
      const tokensEntityService = this.getTokensEntityService();
      if (purgeOldFromData && identifierDataField) {
        await this.deleteStoredTokensByIdentifier({
          filters: { type },
          identifierDataField,
          sourceData: data
        });
      }
      await tokensEntityService.create(objectToSave, {}, {
        ttl: options.ttl || signOptions.expiresIn
      } as DomainCreatePrivateOptions);
    }
    return { result: objectToSave };
  }

  protected async decodeAccessToken(
    token: string,
    moduleConfig: AppConfigDomainIAM
  ): Promise<{
    content?: DecodedTokenContent<TokenEntityFields>;
    externalAccessTokenExpired: boolean;
    internalAccessTokenExpired: boolean;
  }> {
    const { error, externalTokenData, ...accessTokenData } = await this.verify(
      token,
      moduleConfig.jwtAccessSecret,
      {
        // TODO: make this configurable
        verifyExternal: true
      }
    );
    const internalAccessTokenExpired =
      error instanceof Error && error.message === Constants.TOKEN_EXPIRED_ERROR;
    if (error && !internalAccessTokenExpired) {
      this.logger.error(error);
      throw new ApplicationError('Invalid access token.');
    }
    return {
      content: accessTokenData.content,
      externalAccessTokenExpired: Boolean(externalTokenData?.error),
      internalAccessTokenExpired
    };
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

  protected getSignSettings(
    type: TokenType | undefined,
    expiresInMinutes: number | undefined,
    moduleConfig: AppConfigDomainIAM
  ): { expiresIn?: number; secret: string } {
    const {
      accessTokenExpiryTimeInMinutes,
      jwtAccessSecret,
      jwtRefreshSecret,
      refreshTokenExpiryTimeInHours
    } = moduleConfig;
    const refreshTokenExpiryTimeInMinutes =
      refreshTokenExpiryTimeInHours &&
      refreshTokenExpiryTimeInHours * Constants.MINUTES_IN_AN_HOUR;
    const settingsByType: Partial<
      Record<string, { defaultExpiresInMinutes?: number; secret: string }>
    > = {
      [TokenType.Access]: {
        defaultExpiresInMinutes: accessTokenExpiryTimeInMinutes,
        secret: jwtAccessSecret
      },
      // id tokens intentionally use the jwtAccessSecret and the refreshTokenExpiryTimeInHours
      [TokenType.Id]: {
        defaultExpiresInMinutes: refreshTokenExpiryTimeInMinutes,
        secret: jwtAccessSecret
      },
      [TokenType.Refresh]: {
        defaultExpiresInMinutes: refreshTokenExpiryTimeInMinutes,
        secret: jwtRefreshSecret
      }
    };
    const settings = type && settingsByType[type];
    if (!settings) {
      throw new ApplicationError(
        `[TokenManager.create]: Invalid token type - "${type}".`
      );
    }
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

  protected async mergeIdTokenContent(data: {
    content: DecodedTokenContent<TokenEntityFields>;
    identifierDataField?: string;
    moduleConfig: AppConfigDomainIAM;
    renewEnabled: boolean;
  }): Promise<{
    content: DecodedTokenContent<TokenEntityFields>;
    idTokenContent?: DecodedTokenContent<TokenEntityFields>;
    identifierValue?: unknown;
  }> {
    const { content, identifierDataField, moduleConfig, renewEnabled } = data;
    if (!identifierDataField) {
      return { content };
    }
    const tokensEntityService = this.getTokensEntityService();
    const identifierValue = ld.get(content.data, identifierDataField);
    const idToken = await tokensEntityService.findOne({
      filters: {
        [identifierDataField]: identifierValue,
        type: TokenType.Id
      }
    });
    if (!idToken.result) {
      return { content, identifierValue };
    }
    const idTokenData = await this.verify(
      idToken.result.token,
      moduleConfig.jwtAccessSecret
    );
    if (idTokenData.error && !renewEnabled) {
      this.logger.error(idTokenData.error);
      throw new ApplicationError('Invalid or expired id token.');
    }
    if (!idTokenData.content) {
      return { content, identifierValue };
    }
    return {
      content: ld.merge({}, content, idTokenData.content),
      idTokenContent: idTokenData.content,
      identifierValue
    };
  }

  protected async prepareTokenRenewal(data: {
    content?: DecodedTokenContent<TokenEntityFields>;
    internalAccessTokenExpired: boolean;
    externalAccessTokenExpired: boolean;
    moduleConfig: AppConfigDomainIAM;
    options: VerifyAccessTokenOptions;
    token: string;
  }): Promise<VerifyAccessTokenState> {
    const {
      content,
      externalAccessTokenExpired,
      internalAccessTokenExpired,
      moduleConfig,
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
      moduleConfig,
      refreshToken
    });
    // external token renewal preparation
    if (!externalAccessTokenExpired) {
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
    refreshTokenContent?: DecodedTokenContent<object>;
  }): Promise<{ externalAccessToken?: string; externalRefreshToken?: string }> {
    const { content, errorMessageToLog, refreshTokenContent } = data;
    const externalTokenAuthService =
      refreshTokenContent?.data?.externalTokenAuthService;
    const authService =
      externalTokenAuthService && this.authServices[externalTokenAuthService];
    const accessToken = content.data?.externalToken;
    const refreshToken = refreshTokenContent?.data?.externalToken;
    if (!authService || !accessToken || !refreshToken) {
      this.logger.error(errorMessageToLog);
      throw new ApplicationError('Expired access token.');
    }
    const externalAccessTokenRenewalResult =
      await authService.refreshExternalAccessToken({
        accessToken,
        refreshToken
      });
    if (externalAccessTokenRenewalResult.error) {
      // TODO: delete the old token from store
      this.logger.error(errorMessageToLog);
      throw new ApplicationError('Expired access token.');
    }
    // TODO: this
    // if (externalAccessTokenRenewalResult.newIdToken) {
    //   idTokenContent = idTokenData.content;
    //   content = ld.merge(content, idTokenContent);
    // }
    return {
      externalAccessToken: externalAccessTokenRenewalResult.newAccessToken,
      externalRefreshToken: externalAccessTokenRenewalResult.newRefreshToken
    };
  }

  protected async renewIdToken(data: {
    identifierDataField?: string;
    identifierValue: unknown;
    idTokenContent?: DecodedTokenContent<TokenEntityFields>;
    newAccessToken: string;
    newAccessTokenExpiresInMinutes?: number;
  }): Promise<string | undefined> {
    const {
      identifierDataField,
      identifierValue,
      idTokenContent,
      newAccessToken,
      newAccessTokenExpiresInMinutes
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
      } as TokenEntityFields,
      {
        expiresInMinutes: newAccessTokenExpiresInMinutes,
        identifierDataField,
        persist: true,
        purgeOldFromData: true,
        tokenContentOnlyFields: idTokenContentOnlyFields
      }
    );
    return result.token;
  }

  protected async renewTokens(data: {
    content: DecodedTokenContent<TokenEntityFields>;
    identifierValue: unknown;
    idTokenContent?: DecodedTokenContent<TokenEntityFields>;
    options: VerifyAccessTokenOptions;
    state: VerifyAccessTokenState;
  }): Promise<{
    newAccessToken: string;
    newIdToken?: string;
    newRefreshToken: string;
  }> {
    const { content, identifierValue, idTokenContent, options, state } = data;
    const {
      accessTokenDataRefreshTokenField,
      identifierDataField,
      newAccessTokenExpiresInMinutes,
      persistNewToken,
      purgeStoreOnRenew,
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
    if (refreshToken && accessTokenDataRefreshTokenField) {
      tokenData[accessTokenDataRefreshTokenField] = refreshToken;
    }
    // renew the external access token, if enabled
    if (externalRenewEnabled) {
      const { externalAccessToken, externalRefreshToken } =
        await this.renewExternalAccessToken({
          content,
          errorMessageToLog,
          refreshTokenContent
        });
      tokenData.externalToken = externalAccessToken;
      if (externalRefreshToken) {
        refreshTokenData.externalToken = externalRefreshToken;
      }
    }
    // TODO: TTL
    const createOptions = {
      expiresInMinutes: newAccessTokenExpiresInMinutes,
      identifierDataField,
      persist: persistNewToken,
      purgeOldFromData: purgeStoreOnRenew
    };
    // renew the internal access tokens
    const { result } = await this.create(
      tokenData as TokenManagerCreateData<TokenEntityFields>,
      { ...createOptions, tokenContentOnlyFields: ['externalToken'] }
    );
    const newAccessToken = result.token;
    refreshTokenData.accessToken = newAccessToken;
    // renew the internal refreshToken
    const { result: refreshTokenResult } = await this.create(
      refreshTokenData as TokenManagerCreateData<TokenEntityFields>,
      {
        ...createOptions,
        tokenContentOnlyFields: ['accessToken', 'externalToken']
      }
    );
    return {
      newAccessToken,
      newIdToken: await this.renewIdToken({
        identifierDataField,
        identifierValue,
        idTokenContent,
        newAccessToken,
        newAccessTokenExpiresInMinutes
      }),
      newRefreshToken: refreshTokenResult.token
    };
  }

  protected async verify(
    token: string,
    secret: string,
    options?: { forceVerifyExternal?: boolean; verifyExternal?: boolean }
  ): Promise<TokenManagerVerifyResult<TokenEntityFields>> {
    const { configProvider, moduleName } = this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { forceVerifyExternal, verifyExternal } = options || {};
    const data = await new Promise<{
      content?: DecodedTokenContent<TokenEntityFields>;
      error?: unknown;
    }>((resolve) => {
      jwt.verify(token, secret, (err, decoded) => {
        if (err) {
          jwt.verify(
            token,
            secret,
            { ignoreExpiration: true },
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
        resolve({ content: decoded as DecodedTokenContent<TokenEntityFields> });
      });
    });
    // TODO: move this logic to the verifyAccessToken method.
    const returnData: TokenManagerVerifyResult<TokenEntityFields> = { ...data };
    const tokenPayload = data.content?.data;
    if (
      verifyExternal &&
      tokenPayload?.externalToken &&
      tokenPayload.externalTokenAuthService
    ) {
      const authServiceConfig =
        moduleConfig.authServiceSettings?.[
          tokenPayload.externalTokenAuthService
        ];
      if (
        authServiceConfig?.processExternalTokensOnVerify ||
        forceVerifyExternal
      ) {
        const authService =
          this.authServices[tokenPayload.externalTokenAuthService];
        if (!authService) {
          throw new ApplicationError(
            `[IAMTokenManagerService.verify]: Auth service ${tokenPayload.externalTokenAuthService} not configured.`
          );
        }
        returnData.externalTokenData =
          await authService.verifyExternalAccessToken({
            accessToken: tokenPayload.externalToken
          });
      }
    }
    return returnData;
  }

  // TODO: unify the renewal part with the AuthenticationManager.authenticate method's issueTokens part
  async verifyAccessToken(
    token: string,
    options?: VerifyAccessTokenOptions
  ): Promise<VerifyAccessTokenReturnData<TokenEntityFields>> {
    const { configProvider, logger, moduleName } = this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const actualOptions = options || {};
    const { identifierDataField } = actualOptions;
    const { content, externalAccessTokenExpired, internalAccessTokenExpired } =
      await this.decodeAccessToken(token, moduleConfig);
    // check whether the local and/or external access tokens have expired, or whether the local one exists in the cache
    const state =
      internalAccessTokenExpired || externalAccessTokenExpired
        ? await this.prepareTokenRenewal({
            content,
            externalAccessTokenExpired,
            internalAccessTokenExpired,
            moduleConfig,
            options: actualOptions,
            token
          })
        : await this.checkAccessTokenExistsLocally({
            content,
            identifierDataField,
            moduleConfig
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
      moduleConfig,
      renewEnabled: state.renewEnabled
    });
    // TODO: this currently produces a redis error -
    // "[RedisRepositoryService token][Validation Error]: A value is required for non-generated PK column userId"
    if (!state.renewEnabled) {
      return { content: idTokenData.content };
    }
    return {
      content: idTokenData.content,
      ...(await this.renewTokens({
        content: idTokenData.content,
        identifierValue: idTokenData.identifierValue,
        idTokenContent: idTokenData.idTokenContent,
        options: actualOptions,
        state
      }))
    };
  }

  protected async verifyRefreshTokenForRenewal(data: {
    accessTokenData: object;
    accessTokenDataRefreshTokenField: string;
    deleteFromStoreIfExpired?: boolean;
    identifierDataField: string;
    moduleConfig: AppConfigDomainIAM;
    refreshToken: string;
  }): Promise<VerifyAccessTokenState> {
    const {
      accessTokenData,
      accessTokenDataRefreshTokenField,
      deleteFromStoreIfExpired,
      identifierDataField,
      moduleConfig,
      refreshToken
    } = data;
    const { content: refreshTokenContent, error: refreshTokenError } =
      await this.verify(refreshToken, moduleConfig.jwtRefreshSecret);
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
      ld.get(accessTokenData, accessTokenDataRefreshTokenField) === refreshToken
    ) {
      return { ...state, renewEnabled: true, throwError: false };
    }
    return {
      ...state,
      errorMessageToLog:
        '[IAMTokenManagerService.verifyAccessToken]: Mismatched internal refresh token.'
    };
  }
}
