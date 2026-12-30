import * as crypto from 'node:crypto';

import { HttpStatus, Injectable } from '@nestjs/common';

import {
  ApplicationError,
  ConfigProviderService,
  type GenericObject,
  base64UrlEncode
} from '@node-c/core';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { AppConfigTestApp } from '../../../../common/definitions/common.definitions.js';
import { DataAuthMockUsersService } from '../../../../data/authMock/entities/users/users.service.js';
import { DataCacheAuthMockAuthorizationCode } from '../../../../data/cacheAuthMock/entities/authorizationCodes/authorizationCodes.entity.js';
import { DataCacheAuthMockAuthorizationCodesEntityService } from '../../../../data/cacheAuthMock/entities/authorizationCodes/authorizationCodes.service.js';

import {
  DomainAuthMockOAuth2AccessTokenPayload,
  DomainAuthMockOAuth2AuthorizeData,
  DomainAuthMockOAuth2CodeChallengeMethod,
  DomainAuthMockOAuth2Error,
  DomainAuthMockOAuth2GrantType,
  DomainAuthMockOAuth2HashAlgorithm,
  DomainAuthMockOAuth2JWTType,
  DomainAuthMockOAuth2RefreshTokenPayload,
  DomainAuthMockOAuth2ResponseType,
  DomainAuthMockOAuth2Scope,
  DomainAuthMockOAuth2TokenData,
  DomainAuthMockOAuth2TokenName,
  DomainAuthMockOAuth2TokenResponseOverrides,
  DomainAuthMockOAuth2TokenResult,
  DomainAuthMockOAuth2TokenSigningAlgorithm,
  DomainAuthMockOAuth2TokenSubject,
  DomainAuthMockOAuth2TokenType,
  DomainAuthMockOAuth2UserInfo,
  DomainAuthMockOAuth2UserInfoData,
  DomainAuthMockOAuth2UserInfoOverrides
} from './oauth2.definitions.js';

/*
 * A mock of Okta's OAuth2 authorization code flow with PKCE, for the e2e tests. It has no login page - the user is
 * picked by the login hint. The tokens are signed with the client secret, since NodeC doesn't verify the signature of
 * Okta's tokens.
 */
@Injectable()
export class DomainAuthMockOAuth2Service {
  // the users that the e2e tests use for the token response cases - the keys are their emails
  protected tokenResponseOverrides: Partial<
    Record<string, DomainAuthMockOAuth2TokenResponseOverrides>
  > = {
    'oktanoaccesstoken@node-c.com': {
      omittedTokens: [DomainAuthMockOAuth2TokenName.AccessToken]
    },
    'oktanoidtoken@node-c.com': {
      omittedTokens: [DomainAuthMockOAuth2TokenName.IdToken]
    },
    'oktanorefreshtoken@node-c.com': {
      omittedTokens: [DomainAuthMockOAuth2TokenName.RefreshToken]
    },
    'oktaotheraudience@node-c.com': {
      accessTokenAudience: 'http://example.com'
    },
    'oktashortlived@node-c.com': { expiresInSeconds: 2 }
  };
  protected userInfoOverrides: Partial<
    Record<string, DomainAuthMockOAuth2UserInfoOverrides>
  > = {
    'oktaonly@node-c.com': { phoneNumber: '+359000000001' },
    'oktaonlystandalone@node-c.com': { phoneNumber: '+359000000002' },
    'oktauserinfounavailable@node-c.com': { isUnavailable: true }
  };

  constructor(
    protected configProvider: ConfigProviderService<AppConfigTestApp>,
    protected dataAuthorizationCodesService: DataCacheAuthMockAuthorizationCodesEntityService,
    protected dataUsersService: DataAuthMockUsersService
  ) {}

  async authorize(data: DomainAuthMockOAuth2AuthorizeData): Promise<string> {
    const {
      clientId,
      codeChallenge,
      codeChallengeMethod,
      loginHint,
      nonce,
      redirectUri,
      responseType,
      scope,
      state
    } = data;
    const { domain } = this.configProvider.config;
    const oktaSettings = domain.iam.authServiceSettings!.okta.oauth2!;
    const user = loginHint
      ? await this.dataUsersService.findOne({ filters: { email: loginHint } })
      : null;
    const redirectUrl = new URL(redirectUri);
    redirectUrl.searchParams.set('state', state);
    if (
      responseType !== DomainAuthMockOAuth2ResponseType.Code ||
      clientId !== oktaSettings.clientId ||
      (codeChallenge &&
        codeChallengeMethod !== DomainAuthMockOAuth2CodeChallengeMethod.S256) ||
      !user
    ) {
      redirectUrl.searchParams.set(
        'error',
        DomainAuthMockOAuth2Error.AccessDenied
      );
      return redirectUrl.toString();
    }
    const code = crypto
      .randomBytes(domain.authMock.authorizationCodeLengthInBytes)
      .toString('hex');
    await this.dataAuthorizationCodesService.create({
      code,
      codeChallenge,
      email: user.email,
      name: user.name,
      nonce,
      redirectUri,
      scope
    });
    redirectUrl.searchParams.set('code', code);
    return redirectUrl.toString();
  }

  // the code is deleted when it's read, so that it can only be used once, even by an invalid token request
  protected async consumeAuthorizationCode(
    data: DomainAuthMockOAuth2TokenData
  ): Promise<DataCacheAuthMockAuthorizationCode | null> {
    const {
      clientId,
      clientSecret,
      code,
      codeVerifier,
      grantType,
      redirectUri
    } = data;
    if (!code) {
      return null;
    }
    const { originalItems } = await this.dataAuthorizationCodesService.delete({
      filters: { code },
      returnOriginalItems: true
    });
    const codeData = originalItems?.[0];
    const oktaSettings =
      this.configProvider.config.domain.iam.authServiceSettings!.okta.oauth2!;
    const expectedCodeChallenge = codeVerifier
      ? crypto
          .createHash(DomainAuthMockOAuth2HashAlgorithm.SHA256)
          .update(codeVerifier)
          .digest('base64url')
      : undefined;
    if (
      !codeData ||
      grantType !== DomainAuthMockOAuth2GrantType.AuthorizationCode ||
      clientId !== oktaSettings.clientId ||
      clientSecret !== oktaSettings.clientSecret ||
      codeData.redirectUri !== redirectUri ||
      codeData.codeChallenge !== expectedCodeChallenge
    ) {
      return null;
    }
    return codeData;
  }

  // the refresh token is signed, so that the mock can read its subject without storing it
  protected consumeRefreshToken(
    data: DomainAuthMockOAuth2TokenData
  ): DomainAuthMockOAuth2TokenSubject | null {
    const { clientId, clientSecret, refreshToken } = data;
    const oktaSettings =
      this.configProvider.config.domain.iam.authServiceSettings!.okta.oauth2!;
    const payload =
      this.readSignedToken<DomainAuthMockOAuth2RefreshTokenPayload>(
        refreshToken
      );
    if (
      !payload ||
      clientId !== oktaSettings.clientId ||
      clientSecret !== oktaSettings.clientSecret ||
      payload.tokenName !== DomainAuthMockOAuth2TokenName.RefreshToken
    ) {
      return null;
    }
    const { email, name, scope } = payload;
    return { email, name, scope };
  }

  protected createSignature(content: string): string {
    const { clientSecret } =
      this.configProvider.config.domain.iam.authServiceSettings!.okta.oauth2!;
    return crypto
      .createHmac(DomainAuthMockOAuth2HashAlgorithm.SHA256, clientSecret)
      .update(content)
      .digest('base64url');
  }

  async exchangeToken(
    data: DomainAuthMockOAuth2TokenData
  ): Promise<DomainAuthMockOAuth2TokenResult> {
    const { domain } = this.configProvider.config;
    const { accessTokenExpiresInSeconds } = domain.authMock;
    const { accessTokenAudiences, clientId, issuerUri } =
      domain.iam.authServiceSettings!.okta.oauth2!;
    const isRefreshGrant =
      data.grantType === DomainAuthMockOAuth2GrantType.RefreshToken;
    const subject = isRefreshGrant
      ? this.consumeRefreshToken(data)
      : await this.consumeAuthorizationCode(data);
    if (!subject) {
      throw new ApplicationError(
        `invalid_grant: The ${isRefreshGrant ? 'refresh token' : 'authorization code'} is invalid or has expired.`,
        { errorCode: HttpStatus.BAD_REQUEST }
      );
    }
    const { email, name, nonce, scope } = subject;
    const {
      accessTokenAudience,
      expiresInSeconds,
      omittedTokens: omittedTokensList = []
    } = this.tokenResponseOverrides[email] || {};
    const expiresIn = expiresInSeconds || accessTokenExpiresInSeconds;
    const issuedAt = Math.floor(
      Date.now() / Constants.MILLISECONDS_IN_A_SECOND
    );
    const expiresAt = issuedAt + expiresIn;
    const omittedTokens: Record<string, boolean> = {};
    for (const i in omittedTokensList) {
      omittedTokens[omittedTokensList[i]] = true;
    }
    const scopeItems = scope.split(' ');
    const scopes: Record<string, boolean> = {};
    for (const scopeItem of scopeItems) {
      scopes[scopeItem] = true;
    }
    const result: DomainAuthMockOAuth2TokenResult = {
      expires_in: expiresIn,
      scope,
      token_type: DomainAuthMockOAuth2TokenType.Bearer
    };
    if (!omittedTokens[DomainAuthMockOAuth2TokenName.AccessToken]) {
      result.access_token = this.signToken({
        aud: accessTokenAudience || accessTokenAudiences![0],
        cid: clientId,
        exp: expiresAt,
        iat: issuedAt,
        iss: issuerUri,
        scp: scopeItems,
        sub: email
      });
    }
    if (!omittedTokens[DomainAuthMockOAuth2TokenName.IdToken]) {
      result.id_token = this.signToken({
        aud: clientId,
        email,
        exp: expiresAt,
        iat: issuedAt,
        iss: issuerUri,
        // Okta returns the name claim only for the profile scope
        ...(scopes[DomainAuthMockOAuth2Scope.Profile] ? { name } : {}),
        nonce,
        sub: email
      });
    }
    if (!omittedTokens[DomainAuthMockOAuth2TokenName.RefreshToken]) {
      result.refresh_token = this.signToken({
        email,
        iat: issuedAt,
        name,
        scope,
        tokenName: DomainAuthMockOAuth2TokenName.RefreshToken
      });
    }
    return result;
  }

  // returns null when the endpoint is unavailable for the user
  getUserInfo(
    data: DomainAuthMockOAuth2UserInfoData
  ): DomainAuthMockOAuth2UserInfo | null {
    const payload =
      this.readSignedToken<DomainAuthMockOAuth2AccessTokenPayload>(
        data.accessToken
      );
    // only the access tokens have a client id, so the id and refresh tokens are refused too
    if (!payload?.cid) {
      throw new ApplicationError(
        'invalid_token: The access token is invalid.',
        { errorCode: HttpStatus.UNAUTHORIZED }
      );
    }
    const { sub } = payload;
    const { isUnavailable, phoneNumber } = this.userInfoOverrides[sub] || {};
    if (isUnavailable) {
      return null;
    }
    return { phone_number: phoneNumber, sub };
  }

  protected readSignedToken<Payload>(token?: string): Payload | null {
    const [header, body, signature] = token ? token.split('.') : [];
    if (!signature || this.createSignature(`${header}.${body}`) !== signature) {
      return null;
    }
    return JSON.parse(Buffer.from(body, 'base64url').toString());
  }

  protected signToken(payload: GenericObject): string {
    const header = base64UrlEncode(
      JSON.stringify({
        alg: DomainAuthMockOAuth2TokenSigningAlgorithm.HS256,
        typ: DomainAuthMockOAuth2JWTType.JWT
      })
    );
    const body = base64UrlEncode(JSON.stringify(payload));
    return `${header}.${body}.${this.createSignature(`${header}.${body}`)}`;
  }
}
