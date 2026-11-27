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
  VerifyAccessTokenReturnData
} from './iam.tokenManager.definitions.js';

/**
 * Service for managing local access and refresh JWTs.
 */
export class IAMTokenManagerService<TokenEntityFields extends object> {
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

  // TODO: issuer and audience
  async create(
    data: TokenManagerCreateData<TokenEntityFields>,
    options: TokenManagerCreateOptions
  ): Promise<DomainCreateResult<TokenEntity<TokenEntityFields>>> {
    const { configProvider, logger, moduleName, domainTokensEntityService } =
      this;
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
    const signOptions = {} as jwt.SignOptions;
    let secret: string;
    // access token options
    if (type === TokenType.Access) {
      secret = moduleConfig.jwtAccessSecret;
      if (expiresInMinutes) {
        signOptions.expiresIn =
          expiresInMinutes * Constants.SECONDS_IN_A_MINUTE;
      } else if (moduleConfig.accessTokenExpiryTimeInMinutes) {
        signOptions.expiresIn =
          moduleConfig.accessTokenExpiryTimeInMinutes *
          Constants.SECONDS_IN_A_MINUTE;
      }
    }
    // id token options: this intentionally uses the jwtAccessSecret and the jwtRefreshTokenExpiryTimeInMinutes
    else if (type === TokenType.Id) {
      secret = moduleConfig.jwtAccessSecret;
      if (expiresInMinutes) {
        signOptions.expiresIn =
          expiresInMinutes * Constants.SECONDS_IN_A_MINUTE;
      } else if (moduleConfig.refreshTokenExpiryTimeInHours) {
        signOptions.expiresIn =
          moduleConfig.refreshTokenExpiryTimeInHours *
          Constants.MINUTES_IN_AN_HOUR *
          Constants.SECONDS_IN_A_MINUTE;
      }
    }
    // refresh token options
    else if (type === TokenType.Refresh) {
      secret = moduleConfig.jwtRefreshSecret;
      if (expiresInMinutes) {
        signOptions.expiresIn =
          expiresInMinutes * Constants.SECONDS_IN_A_MINUTE;
      } else if (moduleConfig.refreshTokenExpiryTimeInHours) {
        signOptions.expiresIn =
          moduleConfig.refreshTokenExpiryTimeInHours *
          Constants.MINUTES_IN_AN_HOUR *
          Constants.SECONDS_IN_A_MINUTE;
      }
    } else {
      throw new ApplicationError(
        `[TokenManager.create]: Invalid token type - "${type}".`
      );
    }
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
      if (!domainTokensEntityService) {
        throw new ApplicationError(
          `[${moduleName}][TokenManager] domainTokensEntityService not configured.`
        );
      }
      if (purgeOldFromData && identifierDataField) {
        const identifierValue = ld.get(data, identifierDataField);
        if (
          typeof identifierValue !== 'undefined' &&
          typeof identifierValue !== 'object'
        ) {
          await domainTokensEntityService.delete(
            {
              filters: { [identifierDataField]: identifierValue, type }
            },
            { requirePrimaryKeys: true }
          );
        }
      }
      await domainTokensEntityService.create(objectToSave, {}, {
        ttl: options.ttl || signOptions.expiresIn
      } as DomainCreatePrivateOptions);
    }
    return { result: objectToSave };
  }

  // TODO: unify the renewal part with the AuthenticationManager.authenticate method's issueTokens part
  async verifyAccessToken(
    token: string,
    options?: VerifyAccessTokenOptions
  ): Promise<VerifyAccessTokenReturnData<TokenEntityFields>> {
    const { configProvider, domainTokensEntityService, logger, moduleName } =
      this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const {
      accessTokenDataRefreshTokenField,
      deleteFromStoreIfExpired,
      identifierDataField,
      newAccessTokenExpiresInMinutes,
      persistNewToken,
      purgeStoreOnRenew,
      refreshToken
    } = options || {};
    // decode the token
    const { error, externalTokenData, ...accessTokenData } = await this.verify(
      token,
      moduleConfig.jwtAccessSecret,
      {
        // TODO: make this configurable
        verifyExternal: true
      }
    );
    const externalAccessTokenExpired = Boolean(externalTokenData?.error);
    const internalAccessTokenExpired =
      (error as { message: string } | undefined)?.message ===
      Constants.TOKEN_EXPIRED_ERROR;
    if (error && !internalAccessTokenExpired) {
      logger.error(error);
      throw new ApplicationError('Invalid access token.');
    }
    let content = accessTokenData.content;
    let errorMessageToLog: string | undefined;
    let externalRenewEnabled = false;
    let newAccessToken: string | undefined;
    let newIdToken: string | undefined;
    let newRefreshToken: string | undefined;
    let refreshTokenContent: DecodedTokenContent<object> | undefined;
    let renewEnabled = false;
    let throwError = true;
    // check whether the local and/or external access tokens have expired
    if (internalAccessTokenExpired || externalAccessTokenExpired) {
      // prepare renewal if the necessary data is present
      if (identifierDataField && content?.data) {
        if (refreshToken && accessTokenDataRefreshTokenField) {
          // internal refresh token verification
          const { content: rtc, error: refreshTokenError } = await this.verify(
            refreshToken,
            moduleConfig.jwtRefreshSecret
          );
          refreshTokenContent = rtc;
          if (!refreshTokenContent) {
            errorMessageToLog =
              '[IAMTokenManagerService.verifyAccessToken]: Empty internal refresh token.';
          } else if (refreshTokenError) {
            errorMessageToLog = refreshTokenError as string;
            // delete the refresh token from the store
            if (deleteFromStoreIfExpired) {
              if (!domainTokensEntityService) {
                throw new ApplicationError(
                  `[${moduleName}][TokenManager] domainTokensEntityService not configured.`
                );
              }
              await domainTokensEntityService.delete(
                {
                  filters: {
                    [identifierDataField]: ld.get(
                      content.data,
                      identifierDataField
                    ),
                    token: refreshToken,
                    type: TokenType.Refresh
                  }
                },
                { requirePrimaryKeys: true }
              );
            }
          } else {
            const refreshTokenCheckValue = ld.get(
              content.data,
              accessTokenDataRefreshTokenField
            );
            if (refreshTokenCheckValue === refreshToken) {
              renewEnabled = true;
              throwError = false;
            } else {
              errorMessageToLog =
                '[IAMTokenManagerService.verifyAccessToken]: Mismatched internal refresh token.';
            }
          }
          // external token renewal preparation
          if (externalAccessTokenExpired) {
            if (refreshTokenContent?.data?.externalToken) {
              externalRenewEnabled = true;
              renewEnabled = true;
              throwError = false;
            } else {
              errorMessageToLog =
                '[IAMTokenManagerService.verifyAccessToken]: Missing external refresh token.';
              renewEnabled = false;
              throwError = true;
            }
          }
        }
        // no renewal - delete from store if enabled and prepare to throw an error
        else {
          errorMessageToLog =
            '[IAMTokenManagerService.verifyAccessToken]: Access token expired & no refresh token data present or configured.';
          if (deleteFromStoreIfExpired) {
            if (!domainTokensEntityService) {
              throw new ApplicationError(
                `[${moduleName}][TokenManager] domainTokensEntityService not configured.`
              );
            }
            const identifierValue = ld.get(content.data, identifierDataField);
            if (
              typeof identifierValue !== 'undefined' &&
              typeof identifierValue !== 'object'
            ) {
              await domainTokensEntityService.delete(
                {
                  filters: {
                    [identifierDataField]: identifierValue,
                    token,
                    type: TokenType.Access
                  }
                },
                { requirePrimaryKeys: true }
              );
            }
          }
        }
      }
      // otherwise, simply throw an error
      else if (internalAccessTokenExpired) {
        errorMessageToLog =
          '[IAMTokenManagerService.verify]: Internal access token expired.';
      } else if (externalAccessTokenExpired) {
        errorMessageToLog =
          '[IAMTokenManagerService.verify]: External access token expired.';
      } else {
        errorMessageToLog =
          '[IAMTokenManagerService.verify]: Unknown access token error.';
      }
    }
    // check whether the local access token exists in the cache
    else if (moduleConfig.checkAccessTokenExistenceLocally) {
      if (!identifierDataField) {
        errorMessageToLog =
          'The identifierDataField is required when checkAccessTokenExistenceLocally is set to true.';
        throwError = true;
      } else if (content?.data) {
        if (!domainTokensEntityService) {
          throw new ApplicationError(
            `[${moduleName}][TokenManager] domainTokensEntityService not configured.`
          );
        }
        const accessTokenResult = await domainTokensEntityService.findOne({
          filters: {
            [identifierDataField]: ld.get(content.data, identifierDataField),
            type: TokenType.Access
          }
        });
        if (accessTokenResult.result) {
          throwError = false;
        } else {
          errorMessageToLog = 'Access token not found locally.';
          throwError = true;
        }
      } else {
        errorMessageToLog =
          'Content.data is required when checkAccessTokenExistenceLocally is set to true.';
        throwError = true;
      }
    } else {
      throwError = false;
    }
    if (throwError) {
      logger.error(errorMessageToLog);
      throw new ApplicationError('Expired access token.');
    }
    if (content?.data) {
      let idTokenContent: DecodedTokenContent<TokenEntityFields> | undefined;
      let identifierValue: unknown;
      // find and decode the id token, and add its data to the content
      if (identifierDataField) {
        if (!domainTokensEntityService) {
          throw new ApplicationError(
            `[${moduleName}][TokenManager] domainTokensEntityService not configured.`
          );
        }
        identifierValue = ld.get(content.data, identifierDataField);
        const idToken = await domainTokensEntityService.findOne({
          filters: {
            [identifierDataField]: identifierValue,
            type: TokenType.Id
          }
        });
        if (idToken.result) {
          const idTokenData = await this.verify(
            idToken.result.token,
            moduleConfig.jwtAccessSecret
          );
          if (idTokenData.error && !renewEnabled) {
            logger.error(idTokenData.error);
            throw new ApplicationError('Invalid or expired id token.');
          }
          if (idTokenData.content) {
            idTokenContent = idTokenData.content;
            content = ld.merge(content, idTokenContent);
          }
        }
      }
      // TODO: this currently produces a redis error -
      // "[RedisRepositoryService token][Validation Error]: A value is required for non-generated PK column userId"
      // renewal
      if (renewEnabled) {
        const tokenData: TokenManagerCreateData<GenericObject<unknown>> = {
          ...content.data,
          type: TokenType.Access
        };
        const refreshTokenData: TokenManagerCreateData<GenericObject<unknown>> =
          {
            ...refreshTokenContent?.data,
            type: TokenType.Refresh
          };
        if (refreshToken && accessTokenDataRefreshTokenField) {
          tokenData[accessTokenDataRefreshTokenField] = refreshToken;
        }
        // renew the external access token, if enabled
        if (externalRenewEnabled) {
          const externalAccessTokenRenewalResult = await this.authServices[
            refreshTokenContent!.data!.externalTokenAuthService!
          ]!.refreshExternalAccessToken({
            accessToken: content.data!.externalToken!,
            refreshToken: refreshTokenContent!.data!.externalToken!
          });
          if (externalAccessTokenRenewalResult.error) {
            // TODO: delete the old token from store
            logger.error(errorMessageToLog);
            throw new ApplicationError('Expired access token.');
          }
          tokenData.externalToken =
            externalAccessTokenRenewalResult.newAccessToken;
          // TODO: this
          // if (externalAccessTokenRenewalResult.newIdToken) {
          //   idTokenContent = idTokenData.content;
          //   content = ld.merge(content, idTokenContent);
          // }
          if (externalAccessTokenRenewalResult.newRefreshToken) {
            refreshTokenData.externalToken =
              externalAccessTokenRenewalResult.newRefreshToken;
          }
        }
        // TODO: TTL
        // renew the internal access tokens
        const { result } = await this.create(
          tokenData as TokenManagerCreateData<TokenEntityFields>,
          {
            expiresInMinutes: newAccessTokenExpiresInMinutes,
            identifierDataField,
            persist: persistNewToken,
            purgeOldFromData: purgeStoreOnRenew,
            tokenContentOnlyFields: ['externalToken']
          }
        );
        newAccessToken = result.token;
        refreshTokenData.accessToken = newAccessToken;
        // renew the internal refreshToken
        const { result: refreshTokenResult } = await this.create(
          refreshTokenData as TokenManagerCreateData<TokenEntityFields>,
          {
            expiresInMinutes: newAccessTokenExpiresInMinutes,
            identifierDataField,
            persist: persistNewToken,
            purgeOldFromData: purgeStoreOnRenew,
            tokenContentOnlyFields: ['accessToken', 'externalToken']
          }
        );
        newRefreshToken = refreshTokenResult.token;
        // renew the internal idToken
        if (idTokenContent?.data) {
          // the primary key fields of the token store (the identifier field and the type) must be saved with the token
          const idTokenContentOnlyFields = ['accessToken'];
          const idTokenFieldNames = Object.keys(idTokenContent.data);
          for (const i in idTokenFieldNames) {
            const fieldName = idTokenFieldNames[i];
            if (fieldName !== identifierDataField && fieldName !== 'type') {
              idTokenContentOnlyFields.push(fieldName);
            }
          }
          const { result: newIdTokenResult } = await this.create(
            {
              ...idTokenContent.data,
              accessToken: newAccessToken,
              type: TokenType.Id,
              [identifierDataField!]: identifierValue
            } as TokenEntityFields,
            {
              expiresInMinutes: newAccessTokenExpiresInMinutes,
              identifierDataField,
              persist: true,
              purgeOldFromData: true,
              tokenContentOnlyFields: idTokenContentOnlyFields
            }
          );
          newIdToken = newIdTokenResult.token;
        }
      }
    }
    return { content, newAccessToken, newRefreshToken, newIdToken };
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
}
