/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import * as crypto from 'node:crypto';

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { Redis } from 'ioredis';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  TestCourseItemResponseBody,
  TestCourseListResponseBody,
  TestStoredToken,
  TestTokenType,
  TestUserWithRoles
} from './common/e2e.common.definitions.js';
import {
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  BASE_URL_COURSE_PLATFORM_STANDALONE,
  BASE_URL_SSO,
  authorizeWithAuthMock,
  connectToCacheAuth,
  connectToCacheStandalone,
  decodeTokenPayload,
  findUserByEmail,
  getAuthorizationHeaderParts,
  loginUser,
  readEndToEndTestsEnv,
  requestCourses,
  signTestToken
} from './common/e2e.common.js';

function logInThroughStandaloneAPI(
  email: string,
  password: string
): Promise<Response> {
  return fetch(`${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/userLocal`, {
    body: JSON.stringify({ auth: { password }, filters: { email } }),
    headers: { 'content-type': 'application/json' },
    method: HttpMethod.POST
  });
}

async function removeStoredTokens(
  client: Redis,
  storeKey: string,
  tokensToRemove: Record<string, boolean>
): Promise<void> {
  const storedValue = await client.get(storeKey);
  const storedTokens: TestStoredToken[] =
    storedValue === null ? [] : JSON.parse(storedValue);
  const remainingTokens: TestStoredToken[] = [];
  for (const storedToken of storedTokens) {
    if (!Object.hasOwn(tokensToRemove, storedToken.token)) {
      remainingTokens.push(storedToken);
    }
  }
  if (remainingTokens.length) {
    await client.set(storeKey, JSON.stringify(remainingTokens), 'KEEPTTL');
    return;
  }
  await client.del(storeKey);
}

// The standalone API logs users in itself, against the same users as the SSO app, and signs its own tokens with its
// own secrets. These tests cover its login and check that it returns the same results as the delegated API - the data
// and domain behaviour itself is covered by the earlier files.
describe('NodeC.Apps.Test.CoursePlatformStandalone - login and parity with the delegated API', () => {
  let adminAccessToken = '';
  let adminStandaloneAccessToken = '';
  let createdCourseId = 0;
  let user0AccessToken = '';
  let user0StandaloneAccessToken = '';
  beforeAll(async () => {
    adminAccessToken = await loginUser('admin@node-c.com', 'AdminPassword');
    user0AccessToken = await loginUser('user0@node-c.com', 'User0Password');
  });
  it('should log the admin user in through the standalone API', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/userLocal`,
      {
        body: JSON.stringify({
          auth: { password: 'AdminPassword' },
          filters: { email: 'admin@node-c.com' }
        }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('accessToken');
    expect(responseBody).toHaveProperty('idToken');
    expect(responseBody).toHaveProperty('refreshToken');
    adminStandaloneAccessToken = responseBody.accessToken;
  });
  it('should log user 0 in through the standalone API', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/userLocal`,
      {
        body: JSON.stringify({
          auth: { password: 'User0Password' },
          filters: { email: 'user0@node-c.com' }
        }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('accessToken');
    expect(responseBody).toHaveProperty('idToken');
    expect(responseBody).toHaveProperty('refreshToken');
    user0StandaloneAccessToken = responseBody.accessToken;
  });
  it('should throw a bad request error when logging in through the standalone API without the auth field (invalid body vs dto)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/userLocal`,
      {
        body: JSON.stringify({
          filters: { email: 'admin@node-c.com' }
        }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toContain(
      'auth should not be null or undefined'
    );
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should fail to log in through the standalone API with a wrong password', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/userLocal`,
      {
        body: JSON.stringify({
          auth: { password: 'WrongPassword' },
          filters: { email: 'admin@node-c.com' }
        }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should fail to log in through the standalone API with an email that doesn't exist", async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/userLocal`,
      {
        body: JSON.stringify({
          auth: { password: 'AdminPassword' },
          filters: { email: 'nobody@node-c.com' }
        }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should return an error with status 401 when calling the standalone API without an access token', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/courses`
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  // the standalone API signs its tokens with its own secrets
  it('should return an error with status 401 when calling the standalone API with an access token issued by the SSO app', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should return an error with status 401 when calling the standalone API with an access token that has an external token of the password login', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminStandaloneAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const accessToken = signTestToken(
      {
        data: {
          externalToken: 'externalToken',
          authService: 'userLocal',
          userId: 999910
        },
        exp: now + 60,
        iat: now,
        aud,
        iss
      },
      envVars.DOMAIN_COURSE_PLATFORM_STANDALONE_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/courses`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should fail to complete a password login through the standalone API, since the password login has no completion step', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/userLocal`,
      {
        body: JSON.stringify({
          auth: { password: 'AdminPassword' },
          filters: { email: 'admin@node-c.com' }
        }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should return the authorization code request URL with the standalone API as the redirect URI when initiating an Okta login through the standalone API', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/okta`,
      {
        body: JSON.stringify({ auth: {} }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.CREATED);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('accessToken');
    const url = new URL(responseBody.authorizationCodeRequestURL);
    expect(url.searchParams.get('redirect_uri')).toEqual(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/okta`
    );
  });
  it("should fail to complete an Okta login through the standalone API's callback route with an unknown code and state", async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/okta?code=unknownCode&state=unknownState`
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should fail to complete an Okta login through the standalone API, since its config has no audiences for Okta's access token", async () => {
    const callbackUrl = await authorizeWithAuthMock(
      'user0@node-c.com',
      'okta',
      BASE_URL_COURSE_PLATFORM_STANDALONE
    );
    expect(`${callbackUrl.origin}${callbackUrl.pathname}`).toEqual(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/okta`
    );
    const response = await fetch(callbackUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('error');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  // the standalone API's passthrough consumer calls the SSO app with an API key - the cases below check how the SSO
  // app rejects API keys that are missing, wrong or used for routes that aren't allowed for API keys
  it('should return an error with status 403 when calling the SSO app with an empty API key', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users`, {
      headers: { authorization: 'ApiKey  signature' }
    });
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
  });
  it('should return an error with status 403 when calling the SSO app with a wrong API key', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users`, {
      headers: { authorization: 'ApiKey wrongKey signature' }
    });
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
  });
  it('should return an error with status 403 when calling the SSO app with an API key without a signature', async () => {
    const envVars = await readEndToEndTestsEnv();
    const response = await fetch(`${BASE_URL_SSO}/users`, {
      headers: { authorization: `ApiKey ${envVars.API_SSO_API_KEY}` }
    });
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
  });
  it('should return an error with status 403 when calling the SSO app with an API key and a wrong signature', async () => {
    const envVars = await readEndToEndTestsEnv();
    const response = await fetch(`${BASE_URL_SSO}/users?page=1`, {
      headers: { authorization: `ApiKey ${envVars.API_SSO_API_KEY} wrong` }
    });
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
  });
  it("should return an error with status 403 when calling a route that isn't allowed for API keys with a valid API key and signature (signed query)", async () => {
    const envVars = await readEndToEndTestsEnv();
    const signature = crypto
      .createHmac('sha256', envVars.API_SSO_API_SECRET)
      .update('page=1')
      .digest('hex');
    const response = await fetch(`${BASE_URL_SSO}/users?page=1`, {
      headers: {
        authorization: `ApiKey ${envVars.API_SSO_API_KEY} ${signature}`
      }
    });
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
  });
  it("should return an error with status 403 when calling a route that isn't allowed for API keys with a valid API key and signature (signed path)", async () => {
    const envVars = await readEndToEndTestsEnv();
    const signature = crypto
      .createHmac('sha256', envVars.API_SSO_API_SECRET)
      .update('/users')
      .digest('hex');
    const response = await fetch(`${BASE_URL_SSO}/users`, {
      headers: {
        authorization: `ApiKey ${envVars.API_SSO_API_KEY} ${signature}`
      }
    });
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
  });
  it('should fail to log a user in through the passthrough initiation step of the SSO app, since it skips the completion step and finds no user', async () => {
    const envVars = await readEndToEndTestsEnv();
    const body = JSON.stringify({
      auth: {},
      filters: { email: 'user3@node-c.com' }
    });
    const signature = crypto
      .createHmac('sha256', envVars.API_SSO_API_SECRET)
      .update(body)
      .digest('hex');
    const response = await fetch(`${BASE_URL_SSO}/users/auth/passthrough`, {
      body,
      headers: {
        authorization: `ApiKey ${envVars.API_SSO_API_KEY} ${signature}`,
        'content-type': 'application/json'
      },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
  });
  it('should log a user in through the passthrough completion step of the SSO app with the lifetimes of the external tokens', async () => {
    const envVars = await readEndToEndTestsEnv();
    const body = JSON.stringify({
      auth: {
        externalAccessToken: 'externalAccessToken',
        externalAccessTokenExpiresIn: 120,
        externalRefreshToken: 'externalRefreshToken',
        externalRefreshTokenExpiresIn: 7200
      },
      filters: { email: 'user3@node-c.com' }
    });
    const signature = crypto
      .createHmac('sha256', envVars.API_SSO_API_SECRET)
      .update(body)
      .digest('hex');
    const response = await fetch(`${BASE_URL_SSO}/users/auth/passthrough`, {
      body,
      headers: {
        authorization: `ApiKey ${envVars.API_SSO_API_KEY} ${signature}`,
        'content-type': 'application/json'
      },
      method: HttpMethod.PATCH.toUpperCase()
    });
    expect(response.status).toEqual(HttpStatus.OK);
    const { accessToken, refreshToken } = await response.json();
    const accessTokenPayload = decodeTokenPayload(accessToken);
    const refreshTokenPayload = decodeTokenPayload(refreshToken);
    expect(accessTokenPayload.exp - accessTokenPayload.iat).toEqual(120);
    expect(refreshTokenPayload.exp - refreshTokenPayload.iat).toEqual(7200);
  });
  it('should fail to log a user in through the passthrough completion step of the SSO app without filters, since it has no user to search for', async () => {
    const envVars = await readEndToEndTestsEnv();
    const body = JSON.stringify({
      auth: { externalAccessToken: 'externalAccessToken' }
    });
    const signature = crypto
      .createHmac('sha256', envVars.API_SSO_API_SECRET)
      .update(body)
      .digest('hex');
    const response = await fetch(`${BASE_URL_SSO}/users/auth/passthrough`, {
      body,
      headers: {
        authorization: `ApiKey ${envVars.API_SSO_API_KEY} ${signature}`,
        'content-type': 'application/json'
      },
      method: HttpMethod.PATCH.toUpperCase()
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
  });
  it("should renew the access token's expired SSO token through the SSO app, and return the renewed tokens in the Authorization header", async () => {
    const loginResponse = await logInThroughStandaloneAPI(
      'user3@node-c.com',
      'User3Password'
    );
    expect(loginResponse.status).toEqual(HttpStatus.CREATED);
    const { accessToken, refreshToken } = await loginResponse.json();
    const envVars = await readEndToEndTestsEnv();
    const now = Math.floor(Date.now() / 1000);
    const accessTokenPayload = decodeTokenPayload(accessToken);
    const ssoAccessToken = String(accessTokenPayload.data.externalToken);
    const ssoRefreshToken = String(
      decodeTokenPayload(refreshToken).data.externalToken
    );
    // the access token lives as long as its SSO token, so only the SSO token is left expired
    const expiredSSOAccessToken = signTestToken(
      { ...decodeTokenPayload(ssoAccessToken), exp: now - 60, iat: now - 120 },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const validAccessToken = signTestToken(
      {
        ...accessTokenPayload,
        data: {
          ...accessTokenPayload.data,
          externalToken: expiredSSOAccessToken
        },
        exp: now + 60,
        iat: now
      },
      envVars.DOMAIN_COURSE_PLATFORM_STANDALONE_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/courses`,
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
    const renewedSSOAccessToken = String(
      renewedAccessTokenPayload.data.externalToken
    );
    const renewedSSORefreshToken = String(
      decodeTokenPayload(authorizationHeaderParts[2]).data.externalToken
    );
    const userId = `${accessTokenPayload.data.userId}`;
    const ssoClient = await connectToCacheAuth();
    await removeStoredTokens(
      ssoClient,
      `store-cache-auth:token:${userId}:${TestTokenType.Access}`,
      { [renewedSSOAccessToken]: true, [ssoAccessToken]: true }
    );
    await removeStoredTokens(
      ssoClient,
      `store-cache-auth:token:${userId}:${TestTokenType.Refresh}`,
      { [renewedSSORefreshToken]: true, [ssoRefreshToken]: true }
    );
    await ssoClient.quit();
    const standaloneClient = await connectToCacheStandalone();
    await removeStoredTokens(
      standaloneClient,
      `store-cache-standalone-token-${userId}-${TestTokenType.Access}`,
      { [accessToken]: true, [authorizationHeaderParts[1]]: true }
    );
    await removeStoredTokens(
      standaloneClient,
      `store-cache-standalone-token-${userId}-${TestTokenType.Refresh}`,
      { [authorizationHeaderParts[2]]: true, [refreshToken]: true }
    );
    await standaloneClient.quit();
    expect(renewedAccessTokenPayload.data.userId).toEqual(
      accessTokenPayload.data.userId
    );
    expect(renewedSSOAccessToken).not.toEqual(expiredSSOAccessToken);
    expect(decodeTokenPayload(renewedSSOAccessToken).exp).toBeGreaterThan(now);
    expect(renewedSSORefreshToken).not.toEqual(ssoRefreshToken);
  });
  it("should return an error with status 401 and delete the stored refresh token when the SSO app refuses to renew the access token's expired SSO token", async () => {
    const envVars = await readEndToEndTestsEnv();
    const now = Math.floor(Date.now() / 1000);
    const { aud: ssoAud, iss: ssoIss } = decodeTokenPayload(adminAccessToken);
    const { aud: standaloneAud, iss: standaloneIss } = decodeTokenPayload(
      adminStandaloneAccessToken
    );
    const userId = '999937';
    const ssoRefreshToken = signTestToken(
      {
        data: {
          externalToken: 'standaloneRefreshToken',
          authService: 'passthrough',
          userId
        },
        exp: now + 3600,
        iat: now - 10,
        aud: ssoAud,
        iss: ssoIss
      },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET
    );
    const ssoAccessToken = signTestToken(
      {
        data: {
          externalToken: 'standaloneAccessToken',
          authService: 'passthrough',
          refreshToken: ssoRefreshToken,
          userId
        },
        exp: now - 60,
        iat: now - 120,
        aud: ssoAud,
        iss: ssoIss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const standaloneRefreshToken = signTestToken(
      {
        data: {
          externalToken: ssoRefreshToken,
          authService: 'passthrough',
          userId
        },
        exp: now + 3600,
        iat: now - 10,
        aud: standaloneAud,
        iss: standaloneIss
      },
      envVars.DOMAIN_COURSE_PLATFORM_STANDALONE_JWT_REFRESH_SECRET
    );
    const standaloneAccessToken = signTestToken(
      {
        data: {
          externalToken: ssoAccessToken,
          authService: 'passthrough',
          refreshToken: standaloneRefreshToken,
          userId
        },
        exp: now + 60,
        iat: now - 10,
        aud: standaloneAud,
        iss: standaloneIss
      },
      envVars.DOMAIN_COURSE_PLATFORM_STANDALONE_JWT_ACCESS_SECRET
    );
    const storeKey = `store-cache-standalone-token-${userId}-${TestTokenType.Refresh}`;
    const standaloneClient = await connectToCacheStandalone();
    await standaloneClient.set(
      storeKey,
      JSON.stringify([
        {
          createdAt: new Date().toISOString(),
          token: standaloneRefreshToken,
          type: TestTokenType.Refresh,
          userId
        }
      ]),
      'EX',
      60
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/courses`,
      {
        headers: {
          authorization: `Bearer ${standaloneAccessToken} ${standaloneRefreshToken}`
        }
      }
    );
    const storedRefreshTokens = await standaloneClient.get(storeKey);
    await standaloneClient.del(storeKey);
    await standaloneClient.quit();
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
    expect(storedRefreshTokens).toBeNull();
  });
  it('should find all courses as the admin user, the same as the delegated API', async () => {
    const query = '?findAll=true&orderBy[id]=asc';
    const standaloneResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_STANDALONE,
      adminStandaloneAccessToken,
      query
    );
    const delegatedResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      query
    );
    expect(standaloneResponse.status).toEqual(HttpStatus.OK);
    expect(standaloneResponse.body).toHaveProperty('result');
    expect(standaloneResponse.body.result).toEqual(
      delegatedResponse.body.result
    );
  });
  it('should find one course as the admin user, the same as the delegated API', async () => {
    // course 2 isn't deleted by the earlier files
    const standaloneResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_STANDALONE,
      adminStandaloneAccessToken,
      '/item/2'
    );
    const delegatedResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      '/item/2'
    );
    expect(standaloneResponse.status).toEqual(HttpStatus.OK);
    expect(standaloneResponse.body).toHaveProperty('result');
    expect(standaloneResponse.body.result).toEqual(
      delegatedResponse.body.result
    );
  });
  it('should find only the assigned courses as user 0, the same as the delegated API', async () => {
    const standaloneResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_STANDALONE,
      user0StandaloneAccessToken,
      ''
    );
    const delegatedResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      user0AccessToken,
      ''
    );
    expect(standaloneResponse.status).toEqual(HttpStatus.OK);
    expect(standaloneResponse.body).toHaveProperty('result');
    expect(standaloneResponse.body.result).toEqual(
      delegatedResponse.body.result
    );
  });
  it("should throw a forbidden error when user 0 tries to find a course that isn't assigned to them, the same as the delegated API", async () => {
    // course 3 isn't free and isn't assigned to user 0
    const standaloneResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_STANDALONE,
      user0StandaloneAccessToken,
      '?filters[id]=3'
    );
    const delegatedResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      user0AccessToken,
      '?filters[id]=3'
    );
    expect(standaloneResponse.status).toEqual(HttpStatus.FORBIDDEN);
    expect(standaloneResponse.body).not.toHaveProperty('result');
    expect(delegatedResponse.status).toEqual(HttpStatus.FORBIDDEN);
  });
  it('should find only the login logs of user 0, the same as the delegated API', async () => {
    const path = '/userLoginLogs?findAll=true&orderBy[datetime]=asc';
    const standaloneResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}${path}`,
      {
        headers: {
          authorization: `Bearer ${user0StandaloneAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const delegatedResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}${path}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(standaloneResponse.status).toEqual(HttpStatus.OK);
    const standaloneResponseBody = await standaloneResponse.json();
    const delegatedResponseBody = await delegatedResponse.json();
    expect(standaloneResponseBody).toHaveProperty('result');
    expect(standaloneResponseBody.result).toEqual(delegatedResponseBody.result);
  });
  it('should create a course through the standalone API, visible in the delegated API', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/courses`,
      {
        body: JSON.stringify({
          data: { courseTypeId: 1, name: 'Test standalone course' }
        }),
        headers: {
          authorization: `Bearer ${adminStandaloneAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.CREATED);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.courseTypeId).toEqual(1);
    expect(responseBody.result.name).toEqual('Test standalone course');
    createdCourseId = responseBody.result.id;
    const delegatedResponse = await requestCourses<TestCourseItemResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      `/item/${createdCourseId}`
    );
    expect(delegatedResponse.status).toEqual(HttpStatus.OK);
    expect(delegatedResponse.body.result.id).toEqual(createdCourseId);
    expect(delegatedResponse.body.result.courseTypeId).toEqual(1);
    expect(delegatedResponse.body.result.name).toEqual(
      'Test standalone course'
    );
  });
  it('should throw an error when trying to find one login log through the standalone API, since the domain service only allows deleting and finding them', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/userLoginLogs/item/1`,
      {
        headers: {
          authorization: `Bearer ${adminStandaloneAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toContain('Method findOne not implemented');
  });
  it('should fail to create a user through the standalone API with a password that is too weak', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users`,
      {
        body: JSON.stringify({
          data: {
            accountStatusId: 1,
            email: 'weakpassword@node-c.com',
            firstName: 'Weak',
            lastName: 'Password',
            plainTextPassword: 'weak'
          }
        }),
        headers: {
          authorization: `Bearer ${adminStandaloneAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toContain('The password must contain');
  });
  it('should create a user with a role through the standalone API, with the role saved through the many-to-many relation', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users`,
      {
        body: JSON.stringify({
          data: {
            accountStatusId: 1,
            assignedRoles: [{ id: 2 }],
            email: 'relationsuser@node-c.com',
            firstName: 'Relations',
            lastName: 'User',
            plainTextPassword: 'RelationsUser1'
          }
        }),
        headers: {
          authorization: `Bearer ${adminStandaloneAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.CREATED);
    const createdUserId = (await response.json()).result.id;
    const usersResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id]=${createdUserId}&include[]=assignedRoles`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(usersResponse.status).toEqual(HttpStatus.OK);
    const [createdUser]: TestUserWithRoles[] = (await usersResponse.json())
      .result.items;
    expect(createdUser.email).toEqual('relationsuser@node-c.com');
    expect(createdUser.assignedRoles).toHaveLength(1);
    expect(createdUser.assignedRoles[0].id).toEqual(2);
  });
  it('should create a user through the standalone API without returning its password fields, and log the user in with the password it was created with', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users`,
      {
        body: JSON.stringify({
          data: {
            accountStatusId: 1,
            assignedRoles: [{ id: 2 }],
            email: 'passworduser@node-c.com',
            firstName: 'Password',
            lastName: 'User',
            plainTextPassword: 'PasswordUser1'
          }
        }),
        headers: {
          authorization: `Bearer ${adminStandaloneAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.CREATED);
    const responseBody = await response.json();
    expect(responseBody.result).not.toHaveProperty('password');
    expect(responseBody.result).not.toHaveProperty('plainTextPassword');
    const loginResponse = await logInThroughStandaloneAPI(
      'passworduser@node-c.com',
      'PasswordUser1'
    );
    expect(loginResponse.status).toEqual(HttpStatus.CREATED);
    expect(await loginResponse.json()).toHaveProperty('accessToken');
  });
  it("should change a user's password through the standalone API, so that only the new password logs the user in", async () => {
    const user = await findUserByEmail(
      adminAccessToken,
      'passworduser@node-c.com'
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users`,
      {
        body: JSON.stringify({
          data: { plainTextPassword: 'PasswordUser2' },
          filters: { id: user.id }
        }),
        headers: {
          authorization: `Bearer ${adminStandaloneAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const oldPasswordLoginResponse = await logInThroughStandaloneAPI(
      'passworduser@node-c.com',
      'PasswordUser1'
    );
    expect(oldPasswordLoginResponse.status).toEqual(HttpStatus.BAD_REQUEST);
    expect((await oldPasswordLoginResponse.json()).error).toEqual(
      'Authentication failed.'
    );
    const newPasswordLoginResponse = await logInThroughStandaloneAPI(
      'passworduser@node-c.com',
      'PasswordUser2'
    );
    expect(newPasswordLoginResponse.status).toEqual(HttpStatus.CREATED);
    expect(await newPasswordLoginResponse.json()).toHaveProperty('accessToken');
  });
  it('should update a course through the standalone API, visible in the delegated API', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/courses`,
      {
        body: JSON.stringify({
          data: { name: 'Test standalone course updated' },
          filters: { id: createdCourseId }
        }),
        headers: {
          authorization: `Bearer ${adminStandaloneAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.count).toEqual(1);
    const delegatedResponse = await requestCourses<TestCourseItemResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      `/item/${createdCourseId}`
    );
    expect(delegatedResponse.status).toEqual(HttpStatus.OK);
    expect(delegatedResponse.body.result.id).toEqual(createdCourseId);
    expect(delegatedResponse.body.result.courseTypeId).toEqual(1);
    expect(delegatedResponse.body.result.name).toEqual(
      'Test standalone course updated'
    );
  });
  it('should delete a course through the standalone API, no longer visible in the delegated API', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/courses`,
      {
        body: JSON.stringify({
          filters: { id: createdCourseId }
        }),
        headers: {
          authorization: `Bearer ${adminStandaloneAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.count).toEqual(1);
    const delegatedResponse = await requestCourses<TestCourseListResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      `?filters[id]=${createdCourseId}`
    );
    expect(delegatedResponse.status).toEqual(HttpStatus.OK);
    expect(delegatedResponse.body.result.items).toEqual([]);
  });
});
