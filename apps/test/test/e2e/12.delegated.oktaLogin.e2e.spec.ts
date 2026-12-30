/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  TestRequest,
  TestStoredToken,
  TestTokenType,
  TestUserWithRoles
} from './common/e2e.common.definitions.js';
import {
  BASE_URL_AUTH_MOCK,
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  BASE_URL_SSO,
  authorizeWithAuthMock,
  connectToCacheAuth,
  decodeTokenPayload,
  findUserByEmail,
  getAuthorizationHeaderParts,
  getStoredTestTokens,
  loginUser,
  readEndToEndTestsEnv,
  requestCourses,
  signStoredTestToken,
  signTestToken
} from './common/e2e.common.js';

// The delegated API has no login routes - its users log in through the SSO app. Here, they log in with Okta, which is
// mocked by the authMock API (apps/test/src/api/authMock), and the tokens are then used in the delegated API.
describe('NodeC.Apps.Test.CoursePlatformDelegated - Okta login through the SSO app', () => {
  const storedTestTokens: TestStoredToken[] = [];
  let callbackUrl: URL;
  let user0AccessToken = '';
  let user0OktaAccessToken = '';
  let user0OktaIdToken = '';
  beforeAll(async () => {
    user0AccessToken = await loginUser('user0@node-c.com', 'User0Password');
  });
  afterAll(async () => {
    const client = await connectToCacheAuth();
    for (const storedTestToken of storedTestTokens) {
      const { token, type, userId } = storedTestToken;
      const remainingTokens: TestStoredToken[] = [];
      const currentTokens = await getStoredTestTokens(client, userId, type);
      for (const currentToken of currentTokens) {
        if (currentToken.token !== token) {
          remainingTokens.push(currentToken);
        }
      }
      const storeKey = `store-cache-auth:token:${userId}:${type}`;
      if (remainingTokens.length) {
        await client.set(storeKey, JSON.stringify(remainingTokens), 'KEEPTTL');
        continue;
      }
      await client.del(storeKey);
    }
    await client.quit();
  });
  it('should return the authorization code request URL when initiating an Okta login', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/okta`, {
      body: JSON.stringify({ auth: {} }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.CREATED);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('accessToken');
    const url = new URL(responseBody.authorizationCodeRequestURL);
    expect(`${url.origin}${url.pathname}`).toEqual(
      `${BASE_URL_AUTH_MOCK}/oauth2/authorize`
    );
    expect(url.searchParams.get('response_type')).toEqual('code');
    expect(url.searchParams.get('redirect_uri')).toEqual(
      `${BASE_URL_SSO}/users/auth/okta`
    );
    expect(url.searchParams.get('scope')).toEqual(
      'openid profile email groups offline_access'
    );
    expect(url.searchParams.get('code_challenge_method')).toEqual('S256');
    expect(url.searchParams.get('code_challenge')).toBeTruthy();
    expect(url.searchParams.get('nonce')).toBeTruthy();
    expect(url.searchParams.get('state')).toBeTruthy();
  });
  // the auth mock redirects to the SSO app's callback with a code, and the SSO app exchanges it
  it('should log user 0 in with Okta', async () => {
    callbackUrl = await authorizeWithAuthMock('user0@node-c.com');
    expect(`${callbackUrl.origin}${callbackUrl.pathname}`).toEqual(
      `${BASE_URL_SSO}/users/auth/okta`
    );
    const response = await fetch(callbackUrl);
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('accessToken');
    expect(responseBody).toHaveProperty('idToken');
    expect(responseBody).toHaveProperty('refreshToken');
    user0OktaAccessToken = responseBody.accessToken;
    user0OktaIdToken = responseBody.idToken;
  });
  // the local tokens get the lifetime of Okta's access token (expires_in is 3600 seconds in the auth mock)
  it("should issue the local access and id tokens with the lifetime of Okta's access token", () => {
    const accessTokenPayload = decodeTokenPayload(user0OktaAccessToken);
    const idTokenPayload = decodeTokenPayload(user0OktaIdToken);
    expect(accessTokenPayload.exp - accessTokenPayload.iat).toEqual(3600);
    expect(idTokenPayload.exp - idTokenPayload.iat).toEqual(3600);
  });
  it('should find only the assigned courses as user 0 in the delegated API, the same as with the password login', async () => {
    const oktaResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      user0OktaAccessToken,
      ''
    );
    const passwordResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      user0AccessToken,
      ''
    );
    expect(oktaResponse.status).toEqual(HttpStatus.OK);
    expect(oktaResponse.body).toHaveProperty('result');
    expect(oktaResponse.body.result).toEqual(passwordResponse.body.result);
  });
  it("should throw a forbidden error when user 0 tries to find a course that isn't assigned to them in the delegated API", async () => {
    // course 3 isn't free and isn't assigned to user 0
    const response = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      user0OktaAccessToken,
      '?filters[id]=3'
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    expect(response.body).not.toHaveProperty('result');
  });
  // Okta rejects a reused authorization code
  it('should fail to complete an Okta login with an authorization code that was already used', async () => {
    const response = await fetch(callbackUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  // the SSO app has no stored PKCE verifier for this state
  it("should fail to complete an Okta login with a state that the SSO app didn't issue", async () => {
    const validCallbackUrl = await authorizeWithAuthMock('user0@node-c.com');
    const code = validCallbackUrl.searchParams.get('code')!;
    const response = await fetch(
      `${BASE_URL_SSO}/users/auth/okta?code=${code}&state=unknownState`
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  // Okta redirects back with an error and no code for a user that can't log in - the SSO app rejects the callback
  it("should fail to complete an Okta login when Okta doesn't return an authorization code", async () => {
    const errorCallbackUrl = await authorizeWithAuthMock('nobody@node-c.com');
    expect(errorCallbackUrl.searchParams.get('error')).toEqual('access_denied');
    expect(errorCallbackUrl.searchParams.get('code')).toBeNull();
    const response = await fetch(errorCallbackUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toContain(
      'code should not be null or undefined'
    );
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should return the authorization code request URL with the provided redirect URI when initiating an Okta login with an allowed one', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/okta`, {
      body: JSON.stringify({
        auth: { redirectUri: `${BASE_URL_SSO}/users/auth/okta` }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.CREATED);
    const responseBody = await response.json();
    const url = new URL(responseBody.authorizationCodeRequestURL);
    expect(url.searchParams.get('redirect_uri')).toEqual(
      `${BASE_URL_SSO}/users/auth/okta`
    );
  });
  it("should fail to initiate an Okta login with a redirect URI that isn't allowed", async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/okta`, {
      body: JSON.stringify({
        auth: { redirectUri: 'http://example.com/callback' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('authorizationCodeRequestURL');
  });
  it("should fail to complete an Okta login with a redirect URI that isn't allowed", async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/okta`, {
      body: JSON.stringify({
        auth: {
          code: 'unknownCode',
          redirectUri: 'http://example.com/callback',
          state: 'unknownState'
        }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.PATCH.toUpperCase()
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should redirect back with an error when authorizing at the auth mock without a login hint', async () => {
    const initiateResponse = await fetch(`${BASE_URL_SSO}/users/auth/okta`, {
      body: JSON.stringify({ auth: {} }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const { authorizationCodeRequestURL } = await initiateResponse.json();
    const authorizeResponse = await fetch(authorizationCodeRequestURL, {
      redirect: 'manual'
    });
    expect(authorizeResponse.status).toEqual(HttpStatus.FOUND);
    const redirectUrl = new URL(authorizeResponse.headers.get('location')!);
    expect(redirectUrl.searchParams.get('error')).toEqual('access_denied');
    expect(redirectUrl.searchParams.get('code')).toBeNull();
  });
  it('should fail to issue tokens at the auth mock without an authorization code', async () => {
    const response = await fetch(`${BASE_URL_AUTH_MOCK}/oauth2/token`, {
      body: new URLSearchParams({ grant_type: 'authorization_code' }),
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      'invalid_grant: The authorization code is invalid or has expired.'
    );
  });
  it('should fail to renew tokens at the auth mock without a refresh token, or with an access token in its place', async () => {
    const envVars = await readEndToEndTestsEnv();
    const clientData = {
      client_id: envVars.DOMAIN_IAM_OAUTH2_OKTA_CLIENT_ID,
      client_secret: envVars.DOMAIN_IAM_OAUTH2_OKTA_CLIENT_SECRET,
      grant_type: 'refresh_token'
    };
    const accessToken = signTestToken(
      { sub: 'user0@node-c.com' },
      envVars.DOMAIN_IAM_OAUTH2_OKTA_CLIENT_SECRET
    );
    const requestBodies = [
      clientData,
      { ...clientData, refresh_token: accessToken }
    ];
    for (const requestBody of requestBodies) {
      const response = await fetch(`${BASE_URL_AUTH_MOCK}/oauth2/token`, {
        body: new URLSearchParams(requestBody),
        method: HttpMethod.POST
      });
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
      const responseBody = await response.json();
      expect(responseBody.error).toEqual(
        'invalid_grant: The refresh token is invalid or has expired.'
      );
    }
  });
  it('should log a user who exists only in Okta in with Okta, creating the user in the main DB', async () => {
    const adminAccessToken = await loginUser(
      'admin@node-c.com',
      'AdminPassword'
    );
    const usersPreLoginResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[email]=oktaonly@node-c.com`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect((await usersPreLoginResponse.json()).result.items).toEqual([]);
    const oktaOnlyCallbackUrl = await authorizeWithAuthMock(
      'oktaonly@node-c.com'
    );
    const response = await fetch(oktaOnlyCallbackUrl);
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('accessToken');
    const createdUser = await findUserByEmail(
      adminAccessToken,
      'oktaonly@node-c.com'
    );
    expect(createdUser.email).toEqual('oktaonly@node-c.com');
    expect(decodeTokenPayload(responseBody.accessToken).data.userId).toEqual(
      createdUser.id
    );
    const usersWithRolesResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id]=${createdUser.id}&include[]=assignedRoles`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const [createdUserWithRoles]: TestUserWithRoles[] = (
      await usersWithRolesResponse.json()
    ).result.items;
    expect(createdUserWithRoles.assignedRoles).toHaveLength(1);
    expect(createdUserWithRoles.assignedRoles[0].id).toEqual(2);
    expect(createdUserWithRoles.phoneNumber).toEqual('+359000000001');
  });
  it("should fail to create a user who exists only in Okta when the Okta login asks for no profile scope, since the main DB requires the user's names", async () => {
    const callbackWithoutProfileUrl = await authorizeWithAuthMock(
      'oktanoprofile@node-c.com',
      'okta',
      BASE_URL_SSO,
      'openid email'
    );
    const response = await fetch(callbackWithoutProfileUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      "[RBDEntityService][ER_NO_DEFAULT_FOR_FIELD]: Field 'firstName' doesn't have a default value."
    );
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should fail to complete an Okta login when Okta's userinfo endpoint is unavailable", async () => {
    const callbackWithoutUserInfoUrl = await authorizeWithAuthMock(
      'oktauserinfounavailable@node-c.com'
    );
    const response = await fetch(callbackWithoutUserInfoUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      '[iam][okta]: Error getting the user info.'
    );
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should return an error with status 401 when calling the auth mock's userinfo endpoint without an access token", async () => {
    const response = await fetch(`${BASE_URL_AUTH_MOCK}/oauth2/userinfo`);
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
    expect((await response.json()).error).toContain('invalid_token');
  });
  it('should fail to log the user created by the Okta login in with a password, since the user has no password', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { password: 'AnyPassword1' },
        filters: { email: 'oktaonly@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  // the token responses of the users below are changed by the auth mock (DomainAuthMockOAuth2Service.tokenResponseOverrides)
  it("should fail to complete an Okta login when Okta doesn't return an access token", async () => {
    const callbackWithoutAccessTokenUrl = await authorizeWithAuthMock(
      'oktanoaccesstoken@node-c.com'
    );
    const response = await fetch(callbackWithoutAccessTokenUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should fail to complete an Okta login when Okta's access token is for a different audience", async () => {
    const callbackWithOtherAudienceUrl = await authorizeWithAuthMock(
      'oktaotheraudience@node-c.com'
    );
    const response = await fetch(callbackWithOtherAudienceUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('error');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should fail to complete an Okta login of a user who exists only in Okta when Okta doesn't return an id token, since the user can't be created without its data", async () => {
    const callbackWithoutIdTokenUrl = await authorizeWithAuthMock(
      'oktanoidtoken@node-c.com'
    );
    const response = await fetch(callbackWithoutIdTokenUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should log a user in with Okta when Okta returns no refresh token', async () => {
    const callbackWithoutRefreshTokenUrl = await authorizeWithAuthMock(
      'oktanorefreshtoken@node-c.com'
    );
    const response = await fetch(callbackWithoutRefreshTokenUrl);
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('accessToken');
  });
  // the id token gets the lifetime of Okta's access token (2 seconds here), and the access token is signed again with a
  // longer lifetime
  it('should return an error with status 401 when the stored id token of the user has expired', async () => {
    const shortLivedCallbackUrl = await authorizeWithAuthMock(
      'oktashortlived@node-c.com'
    );
    const loginResponse = await fetch(shortLivedCallbackUrl);
    expect(loginResponse.status).toEqual(HttpStatus.OK);
    const { accessToken } = await loginResponse.json();
    const accessTokenPayload = decodeTokenPayload(accessToken);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 3000);
    });
    const envVars = await readEndToEndTestsEnv();
    const now = Math.floor(Date.now() / 1000);
    const validAccessToken = signTestToken(
      { ...accessTokenPayload, exp: now + 60, iat: now },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${validAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
    const accessTokenWithoutExternalToken = await signStoredTestToken(
      {
        data: { userId: accessTokenPayload.data.userId },
        exp: now + 60,
        iat: now,
        aud: accessTokenPayload.aud,
        iss: accessTokenPayload.iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET,
      TestTokenType.Access
    );
    storedTestTokens.push({
      token: accessTokenWithoutExternalToken,
      type: TestTokenType.Access,
      userId: String(accessTokenPayload.data.userId)
    });
    const responseWithoutExternalToken = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${accessTokenWithoutExternalToken}`
        }
      }
    );
    expect(responseWithoutExternalToken.status).toEqual(
      HttpStatus.UNAUTHORIZED
    );
  }, 15000);
  it("should renew Okta's expired access token with Okta's refresh token, and return the renewed tokens in the Authorization header", async () => {
    const shortLivedCallbackUrl = await authorizeWithAuthMock(
      'oktashortlived@node-c.com'
    );
    const loginResponse = await fetch(shortLivedCallbackUrl);
    expect(loginResponse.status).toEqual(HttpStatus.OK);
    const { accessToken, refreshToken } = await loginResponse.json();
    const accessTokenPayload = decodeTokenPayload(accessToken);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 3000);
    });
    const envVars = await readEndToEndTestsEnv();
    const now = Math.floor(Date.now() / 1000);
    const validAccessToken = signTestToken(
      { ...accessTokenPayload, exp: now + 60, iat: now },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: { authorization: `Bearer ${validAccessToken} ${refreshToken}` }
      }
    );
    // the user has no permissions for the courses, so the renewed and authorized request is still forbidden
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const authorizationHeaderParts = getAuthorizationHeaderParts(response);
    expect(authorizationHeaderParts.length).toEqual(3);
    const renewedAccessTokenPayload = decodeTokenPayload(
      authorizationHeaderParts[1]
    );
    expect(renewedAccessTokenPayload.data.userId).toEqual(
      accessTokenPayload.data.userId
    );
    expect(renewedAccessTokenPayload.data.externalToken).toEqual(
      expect.any(String)
    );
    expect(renewedAccessTokenPayload.data.externalToken).not.toEqual(
      accessTokenPayload.data.externalToken
    );
    expect(authorizationHeaderParts[2]).not.toEqual(refreshToken);
  }, 15000);
  it("should accept Okta's access token in an access token with its expiry in milliseconds, and reject it when it has another issuer", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, data, iss } = decodeTokenPayload(user0OktaAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const accessTokenWithExpiryInMilliseconds = await signStoredTestToken(
      {
        data: {
          externalToken: signTestToken(
            {
              aud: BASE_URL_AUTH_MOCK,
              exp: (now + 60) * 10_000,
              iat: now,
              iss: BASE_URL_AUTH_MOCK,
              sub: 'user0@node-c.com'
            },
            'unverified'
          ),
          authService: 'okta',
          userId: data.userId
        },
        exp: now + 60,
        iat: now,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET,
      TestTokenType.Access
    );
    storedTestTokens.push({
      token: accessTokenWithExpiryInMilliseconds,
      type: TestTokenType.Access,
      userId: String(data.userId)
    });
    const responseWithExpiryInMilliseconds = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${accessTokenWithExpiryInMilliseconds}`
        }
      }
    );
    expect(responseWithExpiryInMilliseconds.status).toEqual(HttpStatus.OK);
    const accessTokenWithOtherIssuer = await signStoredTestToken(
      {
        data: {
          externalToken: signTestToken(
            {
              aud: BASE_URL_AUTH_MOCK,
              exp: now + 60,
              iat: now,
              iss: 'http://example.com',
              sub: 'user0@node-c.com'
            },
            'unverified'
          ),
          authService: 'okta',
          userId: data.userId
        },
        exp: now + 60,
        iat: now,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET,
      TestTokenType.Access
    );
    storedTestTokens.push({
      token: accessTokenWithOtherIssuer,
      type: TestTokenType.Access,
      userId: String(data.userId)
    });
    const responseWithOtherIssuer = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${accessTokenWithOtherIssuer}`
        }
      }
    );
    expect(responseWithOtherIssuer.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it("should return an error with status 401 when an access token has an external token of an auth service that the token manager doesn't have", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, data, iss } = decodeTokenPayload(user0OktaAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const accessToken = signTestToken(
      {
        data: {
          externalToken: 'externalToken',
          authService: 'oauth2',
          userId: data.userId
        },
        exp: now + 60,
        iat: now,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should log user 0 in with the generic OAuth2 login, which uses the auth mock as its provider', async () => {
    const oauth2CallbackUrl = await authorizeWithAuthMock(
      'user0@node-c.com',
      'oauth2'
    );
    expect(`${oauth2CallbackUrl.origin}${oauth2CallbackUrl.pathname}`).toEqual(
      `${BASE_URL_SSO}/users/auth/oauth2`
    );
    const response = await fetch(oauth2CallbackUrl);
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('accessToken');
    const user0 = await findUserByEmail(
      await loginUser('admin@node-c.com', 'AdminPassword'),
      'user0@node-c.com'
    );
    expect(decodeTokenPayload(responseBody.accessToken).data.userId).toEqual(
      user0.id
    );
  });
  it("should fail to log a user in with the generic OAuth2 login when the user doesn't exist yet, since the generic OAuth2 service has no mapping for creating users", async () => {
    const oauth2CallbackUrl = await authorizeWithAuthMock(
      'oauth2only@node-c.com',
      'oauth2'
    );
    const response = await fetch(oauth2CallbackUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      '[iam][IAMAuthenticationService]: Method "getUserDataFromExternalTokenPayloads" not implemented.'
    );
  });
  it('should fail to initiate and complete OAuth2 logins when the authorization URL and the token grant URL are missing from the config', async () => {
    const requests: TestRequest[] = [
      {
        body: { auth: {} },
        method: HttpMethod.POST,
        path: '/users/auth/oauth2NoUrls'
      },
      {
        method: HttpMethod.GET,
        path: '/users/auth/oauth2NoUrls?code=unknownCode&state=unknownState'
      }
    ];
    for (const i in requests) {
      const { body, method, path } = requests[i];
      const response = await fetch(`${BASE_URL_SSO}${path}`, {
        body: body ? JSON.stringify(body) : undefined,
        headers: { 'content-type': 'application/json' },
        method
      });
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
      const responseBody = await response.json();
      expect(responseBody.error).toEqual('Authentication failed.');
      expect(responseBody).not.toHaveProperty('accessToken');
      expect(responseBody).not.toHaveProperty('authorizationCodeRequestURL');
    }
  });
  it('should fail to initiate and complete OAuth2 logins when the redirect URI and the allowed incoming redirect URIs are missing from the config', async () => {
    const redirectUri = `${BASE_URL_SSO}/users/auth/oauth2NoRedirect`;
    const requests: TestRequest[] = [
      {
        body: { auth: {} },
        method: HttpMethod.POST,
        path: '/users/auth/oauth2NoRedirect'
      },
      {
        body: { auth: { redirectUri } },
        method: HttpMethod.POST,
        path: '/users/auth/oauth2NoRedirect'
      },
      {
        method: HttpMethod.GET,
        path: '/users/auth/oauth2NoRedirect?code=unknownCode&state=unknownState'
      },
      {
        body: {
          auth: { code: 'unknownCode', redirectUri, state: 'unknownState' }
        },
        method: HttpMethod.PATCH.toUpperCase(),
        path: '/users/auth/oauth2NoRedirect'
      }
    ];
    for (const i in requests) {
      const { body, method, path } = requests[i];
      const response = await fetch(`${BASE_URL_SSO}${path}`, {
        body: body ? JSON.stringify(body) : undefined,
        headers: { 'content-type': 'application/json' },
        method
      });
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
      const responseBody = await response.json();
      expect(responseBody.error).toEqual('Authentication failed.');
      expect(responseBody).not.toHaveProperty('accessToken');
      expect(responseBody).not.toHaveProperty('authorizationCodeRequestURL');
    }
  });
  it('should fail to initiate an OAuth2 login when no scope is provided and none is configured', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/oauth2NoScope`, {
      body: JSON.stringify({ auth: {} }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('authorizationCodeRequestURL');
  });
  it("should return an error with status 403 when the admin calls the SSO app's users routes, since the admin's permissions are for the course platform module", async () => {
    const adminAccessToken = await loginUser(
      'admin@node-c.com',
      'AdminPassword'
    );
    const response = await fetch(`${BASE_URL_SSO}/users`, {
      headers: { authorization: `Bearer ${adminAccessToken}` }
    });
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
  });
  it("should return an error with status 401 when calling a route of the auth mock that isn't anonymous", async () => {
    // the first one matches the anonymous route with a parameter, which has no methods allowed
    const paths = ['/oauth2/keys', '/openid/keys'];
    for (const i in paths) {
      const response = await fetch(`${BASE_URL_AUTH_MOCK}${paths[i]}`);
      expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
    }
  });
  it('should return an error with status 401 when calling the auth mock with an API key, since it has no authorization service', async () => {
    const response = await fetch(`${BASE_URL_AUTH_MOCK}/openid/keys`, {
      headers: { authorization: 'ApiKey key signature' }
    });
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should check the permissions of a forged access token that are missing their resources, have an empty field name or are null', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(user0OktaAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const userId = 999941;
    const permission = {
      id: 1,
      moduleName: 'coursePlatform',
      name: 'TestFindCourses',
      resourceContext: 'CoursePlatformCoursesEntityController'
    };
    const permissionCases = [
      { expectedStatus: HttpStatus.FORBIDDEN, permission },
      {
        expectedStatus: HttpStatus.OK,
        permission: {
          ...permission,
          forbiddenInputData: { '': 'value' },
          resources: ['find']
        }
      },
      { expectedStatus: HttpStatus.INTERNAL_SERVER_ERROR, permission: null }
    ];
    for (const permissionCase of permissionCases) {
      const accessToken = await signStoredTestToken(
        {
          aud,
          data: {
            user: {
              currentPermissions: { 1: permissionCase.permission },
              id: userId
            },
            userId
          },
          exp: now + 60,
          iat: now,
          iss
        },
        envVars.DOMAIN_IAM_JWT_ACCESS_SECRET,
        TestTokenType.Access
      );
      storedTestTokens.push({
        token: accessToken,
        type: TestTokenType.Access,
        userId: String(userId)
      });
      const { status } = await requestCourses(
        BASE_URL_COURSE_PLATFORM_DELEGATED,
        accessToken,
        ''
      );
      expect(status).toEqual(permissionCase.expectedStatus);
    }
  });
});
