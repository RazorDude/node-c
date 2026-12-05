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

import {
  DomainAuthMockOAuth2AuthorizationCodeData,
  DomainAuthMockOAuth2AuthorizeData,
  DomainAuthMockOAuth2TokenData,
  DomainAuthMockOAuth2TokenResponseOverrides,
  DomainAuthMockOAuth2TokenResult
} from './oauth2.definitions.js';

/*
 * A mock of Okta's OAuth2 authorization code flow with PKCE, for the e2e tests. It has no login page - the user is
 * picked by the login hint. The tokens are signed with the client secret, since NodeC doesn't verify the signature of
 * Okta's tokens.
 */
@Injectable()
export class DomainAuthMockOAuth2Service {
  protected authorizationCodes = new Map<
    string,
    DomainAuthMockOAuth2AuthorizationCodeData
  >();
  // the users that the e2e tests use for the token response cases - the keys are their emails
  protected tokenResponseOverrides: Partial<
    Record<string, DomainAuthMockOAuth2TokenResponseOverrides>
  > = {
    'oktanoaccesstoken@node-c.com': { omittedTokens: ['access_token'] },
    'oktanoidtoken@node-c.com': { omittedTokens: ['id_token'] },
    'oktanorefreshtoken@node-c.com': { omittedTokens: ['refresh_token'] },
    'oktaotheraudience@node-c.com': {
      accessTokenAudience: 'http://example.com'
    },
    'oktashortlived@node-c.com': { expiresInSeconds: 2 }
  };

  constructor(
    protected configProvider: ConfigProviderService<AppConfigTestApp>,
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
      responseType !== 'code' ||
      clientId !== oktaSettings.clientId ||
      (codeChallenge && codeChallengeMethod !== 'S256') ||
      !user
    ) {
      redirectUrl.searchParams.set('error', 'access_denied');
      return redirectUrl.toString();
    }
    const code = crypto
      .randomBytes(domain.authMock.authorizationCodeLengthInBytes)
      .toString('hex');
    this.authorizationCodes.set(code, {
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

  exchangeAuthorizationCode(
    data: DomainAuthMockOAuth2TokenData
  ): DomainAuthMockOAuth2TokenResult {
    const { domain } = this.configProvider.config;
    const { accessTokenExpiresInSeconds, refreshTokenLengthInBytes } =
      domain.authMock;
    const { accessTokenAudiences, clientId, clientSecret, issuerUri } =
      domain.iam.authServiceSettings!.okta.oauth2!;
    const code = data.code || '';
    const codeData = this.authorizationCodes.get(code);
    // an authorization code can only be used once
    this.authorizationCodes.delete(code);
    if (
      !codeData ||
      !this.isTokenRequestValid(data, codeData, clientId, clientSecret)
    ) {
      throw new ApplicationError(
        'invalid_grant: The authorization code is invalid or has expired.',
        { errorCode: HttpStatus.BAD_REQUEST }
      );
    }
    const { email, name, nonce, scope } = codeData;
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
    const result: DomainAuthMockOAuth2TokenResult = {
      expires_in: expiresIn,
      scope,
      token_type: 'Bearer'
    };
    if (!omittedTokens.access_token) {
      result.access_token = this.signToken(
        {
          aud: accessTokenAudience || accessTokenAudiences![0],
          cid: clientId,
          exp: expiresAt,
          iat: issuedAt,
          iss: issuerUri,
          scp: scope.split(' '),
          sub: email
        },
        clientSecret
      );
    }
    if (!omittedTokens.id_token) {
      result.id_token = this.signToken(
        {
          aud: clientId,
          email,
          exp: expiresAt,
          iat: issuedAt,
          iss: issuerUri,
          name,
          nonce,
          sub: email
        },
        clientSecret
      );
    }
    if (!omittedTokens.refresh_token) {
      result.refresh_token = crypto
        .randomBytes(refreshTokenLengthInBytes)
        .toString('hex');
    }
    return result;
  }

  // Moved to a separate method to reducle cognitive complexity.
  protected isTokenRequestValid(
    data: DomainAuthMockOAuth2TokenData,
    codeData: DomainAuthMockOAuth2AuthorizationCodeData,
    clientId: string,
    clientSecret: string
  ): boolean {
    const expectedCodeChallenge = data.codeVerifier
      ? crypto
          .createHash('sha256')
          .update(data.codeVerifier)
          .digest('base64url')
      : undefined;
    return (
      data.grantType === 'authorization_code' &&
      data.clientId === clientId &&
      data.clientSecret === clientSecret &&
      codeData.redirectUri === data.redirectUri &&
      codeData.codeChallenge === expectedCodeChallenge
    );
  }

  protected signToken(payload: GenericObject, secret: string): string {
    const header = base64UrlEncode(
      JSON.stringify({ alg: 'HS256', typ: 'JWT' })
    );
    const body = base64UrlEncode(JSON.stringify(payload));
    const signature = crypto
      .createHmac('sha256', secret)
      .update(`${header}.${body}`)
      .digest('base64url');
    return `${header}.${body}.${signature}`;
  }
}
