/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import { resolve } from 'node:path';

import { HttpStatus } from '@nestjs/common';

import { type GenericObject, HttpMethod } from '@node-c/core';

import { Redis } from 'ioredis';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  TestCourseItemResponseBody,
  TestCourseListResponseBody,
  TestProfileImageUpload,
  TestRequest,
  TestStoredToken,
  TestTokenType,
  TestUser,
  TestUserWithRoles
} from './common/e2e.common.definitions.js';
import {
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  BASE_URL_COURSE_PLATFORM_STANDALONE,
  BASE_URL_SSO,
  authorizeWithAuthMock,
  connectToCacheAuth,
  connectToCacheRedisStandalone,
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

async function requestStandaloneAPI<ResponseBody = GenericObject>(
  accessToken: string,
  request: TestRequest
): Promise<{ body: ResponseBody; status: number }> {
  const { body, method, path } = request;
  const response = await fetch(
    `${BASE_URL_COURSE_PLATFORM_STANDALONE}${path}`,
    {
      body: JSON.stringify(body),
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json'
      },
      method: method.toUpperCase()
    }
  );
  return { body: await response.json(), status: response.status };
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
  it('should create and log in a user who exists only in Okta through the standalone API', async () => {
    const callbackUrl = await authorizeWithAuthMock(
      'oktaonlystandalone@node-c.com',
      'okta',
      BASE_URL_COURSE_PLATFORM_STANDALONE
    );
    expect(`${callbackUrl.origin}${callbackUrl.pathname}`).toEqual(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/okta`
    );
    const response = await fetch(callbackUrl);
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('accessToken');
    const user = await findUserByEmail(
      adminAccessToken,
      'oktaonlystandalone@node-c.com'
    );
    expect(decodeTokenPayload(responseBody.accessToken).data.userId).toEqual(
      user.id
    );
    expect(user.phoneNumber).toEqual('+359000000002');
  });
  it("should fail to complete an Okta login through the standalone API when Okta doesn't return an access token", async () => {
    const callbackUrl = await authorizeWithAuthMock(
      'oktanoaccesstoken@node-c.com',
      'okta',
      BASE_URL_COURSE_PLATFORM_STANDALONE
    );
    const response = await fetch(callbackUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should fail to complete an Okta login through the standalone API when Okta doesn't return an id token", async () => {
    const callbackUrl = await authorizeWithAuthMock(
      'oktanoidtoken@node-c.com',
      'okta',
      BASE_URL_COURSE_PLATFORM_STANDALONE
    );
    const response = await fetch(callbackUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should fail to complete an Okta login through the standalone API when Okta's userinfo endpoint is unavailable, and log the failure without the user's token", async () => {
    const callbackUrl = await authorizeWithAuthMock(
      'oktauserinfounavailable@node-c.com',
      'okta',
      BASE_URL_COURSE_PLATFORM_STANDALONE
    );
    const response = await fetch(callbackUrl);
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      '[coursePlatformStandalone][okta]: Error getting the user info.'
    );
    expect(responseBody).not.toHaveProperty('accessToken');
    const appLog = await fs.readFile(
      resolve(
        import.meta.dirname,
        '../../../../logs/app_logs_endToEndTests.txt'
      ),
      'utf8'
    );
    const logLines: string[] = [];
    for (const line of appLog.split('\n')) {
      if (line.indexOf('failed to get the user info with status 503') !== -1) {
        logLines.push(line);
      }
    }
    expect(logLines).toHaveLength(1);
    expect(logLines[0]).not.toContain('Bearer');
  });
  it("should load the user again in the standalone API when the user's stored id token is gone, without the permissions that only the id token has", async () => {
    const { userId } = decodeTokenPayload(user0StandaloneAccessToken).data;
    const storeKey = `store-cache-standalone-token-${userId}-id`;
    const client = await connectToCacheStandalone();
    const storedIdTokens = await client.getdel(storeKey);
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/courses`,
      { headers: { authorization: `Bearer ${user0StandaloneAccessToken}` } }
    );
    await client.set(storeKey, String(storedIdTokens), 'EX', 600);
    await client.quit();
    expect(storedIdTokens).toEqual(expect.any(String));
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
  });
  it('should return an error with status 401 when the user of a valid access token of the standalone API does not exist', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminStandaloneAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const userId = 999943;
    const accessToken = signTestToken(
      { data: { userId }, exp: now + 60, iat: now, aud, iss },
      envVars.DOMAIN_COURSE_PLATFORM_STANDALONE_JWT_ACCESS_SECRET
    );
    const storeKey = `store-cache-standalone-token-${userId}-${TestTokenType.Access}`;
    const client = await connectToCacheStandalone();
    await client.set(
      storeKey,
      JSON.stringify([
        {
          createdAt: new Date().toISOString(),
          token: accessToken,
          type: TestTokenType.Access,
          userId: String(userId)
        }
      ]),
      'EX',
      60
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/courses`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    await client.del(storeKey);
    await client.quit();
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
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
  it('should return 200 for an API-key POST health check without a body', async () => {
    const envVars = await readEndToEndTestsEnv();
    const signature = crypto
      .createHmac('sha256', envVars.API_SSO_API_SECRET)
      .update('/health')
      .digest('hex');
    const response = await fetch(`${BASE_URL_SSO}/health`, {
      headers: {
        authorization: `ApiKey ${envVars.API_SSO_API_KEY} ${signature}`
      },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.OK);
    expect(await response.json()).toEqual({ ok: true });
  });
  it('should return 200 for an API-key POST health check with a text/plain body', async () => {
    const envVars = await readEndToEndTestsEnv();
    const body = 'ping';
    const signature = crypto
      .createHmac('sha256', envVars.API_SSO_API_SECRET)
      .update(body)
      .digest('hex');
    const response = await fetch(`${BASE_URL_SSO}/health`, {
      body,
      headers: {
        authorization: `ApiKey ${envVars.API_SSO_API_KEY} ${signature}`,
        'content-type': 'text/plain'
      },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.OK);
    expect(await response.json()).toEqual({ ok: true });
  });
  it('should return the full upstream health response for an API-key GET health/upstream check', async () => {
    const envVars = await readEndToEndTestsEnv();
    const signature = crypto
      .createHmac('sha256', envVars.API_SSO_API_SECRET)
      .update('/health/upstream')
      .digest('hex');
    const response = await fetch(`${BASE_URL_SSO}/health/upstream`, {
      headers: {
        authorization: `ApiKey ${envVars.API_SSO_API_KEY} ${signature}`
      }
    });
    expect(response.status).toEqual(HttpStatus.OK);
    expect(await response.json()).toEqual({
      ok: true,
      serviceName: 'authMock',
      status: 200
    });
  });
  it('should throw an error when the upstream health check fails', async () => {
    const envVars = await readEndToEndTestsEnv();
    const signature = crypto
      .createHmac('sha256', envVars.API_SSO_API_SECRET)
      .update('fail=true')
      .digest('hex');
    const response = await fetch(`${BASE_URL_SSO}/health/upstream?fail=true`, {
      headers: {
        authorization: `ApiKey ${envVars.API_SSO_API_KEY} ${signature}`
      }
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      'An httpRequest error with statusCode 503 has occurred.'
    );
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
  it("should fail to renew tokens through the SSO app while the access token hasn't expired", async () => {
    const loginResponse = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { password: 'User3Password' },
        filters: { email: 'user3@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(loginResponse.status).toEqual(HttpStatus.CREATED);
    const { accessToken, refreshToken } = await loginResponse.json();
    const envVars = await readEndToEndTestsEnv();
    const body = JSON.stringify({ accessToken, refreshToken });
    const signature = crypto
      .createHmac('sha256', envVars.API_SSO_API_SECRET)
      .update(body)
      .digest('hex');
    const response = await fetch(`${BASE_URL_SSO}/users/tokens`, {
      body,
      headers: {
        authorization: `ApiKey ${envVars.API_SSO_API_KEY} ${signature}`,
        'content-type': 'application/json'
      },
      method: HttpMethod.PUT
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('newAccessToken');
  });
  it('should fail to log a user in through the passthrough completion step of the SSO app when no user has the email in the filters', async () => {
    const envVars = await readEndToEndTestsEnv();
    const body = JSON.stringify({
      auth: { externalAccessToken: 'externalAccessToken' },
      filters: { email: 'nobody@node-c.com' }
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
    expect(responseBody).not.toHaveProperty('accessToken');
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
    const path =
      '/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc';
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
  it('should import several students with the student role, even when a column is mapped to the roles, and return them without their secret fields', async () => {
    const { body, status } = await requestStandaloneAPI<{
      result: TestUser[];
    }>(adminStandaloneAccessToken, {
      body: {
        columnMapping: {
          'E-mail': 'email',
          'First name': 'firstName',
          'Last name': 'lastName',
          Password: 'plainTextPassword',
          Roles: 'assignedRoles'
        },
        data: [
          {
            'E-mail': 'importedstudent0@node-c.com',
            'First name': 'Imported',
            'Last name': 'Student 0',
            Notes: 'Moved from another class',
            Password: 'ImportedStudent0',
            Roles: [{ id: 1 }]
          },
          {
            'E-mail': 'importedstudent1@node-c.com',
            'First name': 'Imported',
            'Last name': 'Student 1',
            Password: 'ImportedStudent1'
          }
        ]
      },
      method: HttpMethod.POST,
      path: '/users/bulk'
    });
    expect(status).toEqual(HttpStatus.CREATED);
    expect(body.result).toHaveLength(2);
    for (const i in body.result) {
      const importedStudent = body.result[i];
      expect(importedStudent.email).toEqual(`importedstudent${i}@node-c.com`);
      expect(importedStudent).not.toHaveProperty('Notes');
      expect(importedStudent).not.toHaveProperty('password');
      expect(importedStudent).not.toHaveProperty('plainTextPassword');
    }
    const [{ id: firstStudentId }, { id: secondStudentId }] = body.result;
    const usersResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][]=${firstStudentId}&filters[id][]=${secondStudentId}&include[]=assignedRoles`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(usersResponse.status).toEqual(HttpStatus.OK);
    const importedStudents: TestUserWithRoles[] = (await usersResponse.json())
      .result.items;
    expect(importedStudents).toHaveLength(2);
    for (const importedStudent of importedStudents) {
      expect(importedStudent.assignedRoles).toHaveLength(1);
      expect(importedStudent.assignedRoles[0].id).toEqual(2);
    }
    const loginResponse = await logInThroughStandaloneAPI(
      'importedstudent1@node-c.com',
      'ImportedStudent1'
    );
    expect(loginResponse.status).toEqual(HttpStatus.CREATED);
  });
  it('should return an error with status 400 when a student import has an unknown option, or a column mapping that is an array or null', async () => {
    const columnMapping = { 'E-mail': 'email' };
    const data = [{ 'E-mail': 'rejectedstudent@node-c.com' }];
    const bodies: GenericObject[] = [
      { columnMapping, data, dryRun: true },
      { columnMapping: ['email'], data },
      { columnMapping: null, data }
    ];
    for (const body of bodies) {
      const { status } = await requestStandaloneAPI(
        adminStandaloneAccessToken,
        { body, method: HttpMethod.POST, path: '/users/bulk' }
      );
      expect(status).toEqual(HttpStatus.BAD_REQUEST);
    }
    expect(
      await findUserByEmail(adminAccessToken, 'rejectedstudent@node-c.com')
    ).toBeUndefined();
  });
  it('should reject a student import while another one of the same administrator is running, or while too many are running', async () => {
    const { userId } = decodeTokenPayload(adminStandaloneAccessToken).data;
    const lockKeyPrefix = 'store-cache-redis-standalone-importLock-user';
    const importRequest = {
      body: {
        columnMapping: { 'E-mail': 'email' },
        data: [{ 'E-mail': 'rejectedstudent@node-c.com' }]
      },
      method: HttpMethod.POST,
      path: '/users/bulk'
    };
    const client = await connectToCacheRedisStandalone();
    // the successful import of the earlier case has released its lock
    expect(await client.exists(`${lockKeyPrefix}-${userId}`)).toEqual(0);
    await client.set(
      `${lockKeyPrefix}-${userId}`,
      JSON.stringify({ entityName: 'user', userId }),
      'EX',
      60
    );
    const ownImportRunningResponse = await requestStandaloneAPI<{
      error: string;
    }>(adminStandaloneAccessToken, importRequest);
    // the refused import must not release the lock of the running one
    const removedLocksCount = await client.del(`${lockKeyPrefix}-${userId}`);
    const otherUserIds = [999945, 999946];
    for (const otherUserId of otherUserIds) {
      await client.set(
        `${lockKeyPrefix}-${otherUserId}`,
        JSON.stringify({ entityName: 'user', userId: otherUserId }),
        'EX',
        60
      );
    }
    const tooManyImportsResponse = await requestStandaloneAPI<{
      error: string;
    }>(adminStandaloneAccessToken, importRequest);
    const remainingLockKeys = await client.keys(`${lockKeyPrefix}-*`);
    await client.del(`${lockKeyPrefix}-999945`, `${lockKeyPrefix}-999946`);
    await client.quit();
    expect(removedLocksCount).toEqual(1);
    expect(remainingLockKeys.sort()).toEqual([
      `${lockKeyPrefix}-999945`,
      `${lockKeyPrefix}-999946`
    ]);
    expect(ownImportRunningResponse.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(ownImportRunningResponse.body.error).toEqual(
      `[RedisEntityRepositoryServiceimportLock][Unique Error]: An entry already exists for key user-${userId}.`
    );
    expect(tooManyImportsResponse.status).toEqual(HttpStatus.TOO_MANY_REQUESTS);
    expect(tooManyImportsResponse.body.error).toEqual(
      'Too many imports are running.'
    );
  });
  it('should run only one of several student imports that the same administrator starts at the same moment', async () => {
    const columnMapping = {
      'E-mail': 'email',
      'First name': 'firstName',
      'Last name': 'lastName',
      Password: 'plainTextPassword'
    };
    const data: GenericObject<string>[] = [];
    for (let i = 0; i < 100; i++) {
      data.push({
        'E-mail': `simultaneousstudent${i}@node-c.com`,
        'First name': 'Simultaneous',
        'Last name': `Student ${i}`,
        Password: `SimultaneousStudent${i}`
      });
    }
    const importPromises: Promise<{ status: number }>[] = [];
    for (let i = 0; i < 5; i++) {
      importPromises.push(
        requestStandaloneAPI(adminStandaloneAccessToken, {
          body: { columnMapping, data },
          method: HttpMethod.POST,
          path: '/users/bulk'
        })
      );
    }
    const importResponses = await Promise.all(importPromises);
    const countsByStatus: Record<number, number> = {};
    for (const importResponse of importResponses) {
      const { status } = importResponse;
      countsByStatus[status] = (countsByStatus[status] || 0) + 1;
    }
    expect(countsByStatus).toEqual({
      [HttpStatus.BAD_REQUEST]: 4,
      [HttpStatus.CREATED]: 1
    });
  });
  it('should create pending profile image uploads, mark one of them as uploaded and delete the other one', async () => {
    const { userId } = decodeTokenPayload(adminStandaloneAccessToken).data;
    const { body, status } = await requestStandaloneAPI<{
      result: TestProfileImageUpload[];
    }>(adminStandaloneAccessToken, {
      body: {
        data: [
          { contentType: 'image/png', name: 'original.png' },
          { contentType: 'image/webp', name: 'thumbnail.webp' }
        ]
      },
      method: HttpMethod.POST,
      path: '/profileImageUploads/bulk'
    });
    expect(status).toEqual(HttpStatus.CREATED);
    expect(body.result).toHaveLength(2);
    const [originalUpload, thumbnailUpload] = body.result;
    expect(originalUpload).toMatchObject({
      contentType: 'image/png',
      id: expect.any(String),
      name: 'original.png',
      status: 'pending',
      userId
    });
    expect(thumbnailUpload).toMatchObject({ status: 'pending', userId });
    expect(thumbnailUpload.id).not.toEqual(originalUpload.id);
    const updateResponse = await requestStandaloneAPI<{
      result: { count: number };
    }>(adminStandaloneAccessToken, {
      body: {
        data: { status: 'uploaded' },
        filters: { id: originalUpload.id }
      },
      method: HttpMethod.PATCH,
      path: '/profileImageUploads'
    });
    expect(updateResponse.status).toEqual(HttpStatus.OK);
    expect(updateResponse.body.result.count).toEqual(1);
    const deleteResponse = await requestStandaloneAPI<{
      result: { count: number };
    }>(adminStandaloneAccessToken, {
      body: { filters: { id: thumbnailUpload.id } },
      method: HttpMethod.DELETE,
      path: '/profileImageUploads'
    });
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    expect(deleteResponse.body.result.count).toEqual(1);
    const client = await connectToCacheStandalone();
    const storeKeyPrefix = 'store-cache-standalone-profileImageUpload';
    const storedOriginalUpload = await client.get(
      `${storeKeyPrefix}-${originalUpload.id}`
    );
    const storedThumbnailUpload = await client.get(
      `${storeKeyPrefix}-${thumbnailUpload.id}`
    );
    await client.quit();
    expect(JSON.parse(String(storedOriginalUpload))).toMatchObject({
      name: 'original.png',
      status: 'uploaded'
    });
    expect(storedThumbnailUpload).toBeNull();
    const adminUser = await findUserByEmail(
      adminAccessToken,
      'admin@node-c.com'
    );
    expect(adminUser.profileImageKey).toEqual(
      `profileImages/${userId}/${originalUpload.id}`
    );
  });
  it('should not allow a user to create, update or delete the profile image uploads of another user', async () => {
    const { userId } = decodeTokenPayload(adminStandaloneAccessToken).data;
    const { body } = await requestStandaloneAPI<{
      result: TestProfileImageUpload[];
    }>(adminStandaloneAccessToken, {
      body: { data: [{ contentType: 'image/png', name: 'admin.png' }] },
      method: HttpMethod.POST,
      path: '/profileImageUploads/bulk'
    });
    const [{ id }] = body.result;
    const data = { status: 'uploaded' };
    const requests: (TestRequest & { expectedStatus: number })[] = [
      {
        body: {
          data: [{ contentType: 'image/png', name: 'user0.png', userId }]
        },
        expectedStatus: HttpStatus.FORBIDDEN,
        method: HttpMethod.POST,
        path: '/profileImageUploads/bulk'
      },
      {
        body: { data, filters: { id, userId } },
        expectedStatus: HttpStatus.FORBIDDEN,
        method: HttpMethod.PATCH,
        path: '/profileImageUploads'
      },
      {
        body: { data, filters: { id } },
        expectedStatus: HttpStatus.NOT_FOUND,
        method: HttpMethod.PATCH,
        path: '/profileImageUploads'
      },
      {
        body: { filters: { id, userId } },
        expectedStatus: HttpStatus.FORBIDDEN,
        method: HttpMethod.DELETE,
        path: '/profileImageUploads'
      }
    ];
    for (const request of requests) {
      const { status } = await requestStandaloneAPI(
        user0StandaloneAccessToken,
        request
      );
      expect(status).toEqual(request.expectedStatus);
    }
    const deleteResponse = await requestStandaloneAPI<{
      result: { count: number };
    }>(user0StandaloneAccessToken, {
      body: { filters: { id } },
      method: HttpMethod.DELETE,
      path: '/profileImageUploads'
    });
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    expect(deleteResponse.body.result.count).toEqual(0);
    const client = await connectToCacheStandalone();
    const storedUpload = await client.get(
      `store-cache-standalone-profileImageUpload-${id}`
    );
    await client.quit();
    expect(JSON.parse(String(storedUpload))).toMatchObject({
      status: 'pending',
      userId
    });
  });
  it("should reject a profile image upload whose file isn't an image or has no extension, an unknown status, and the update of an upload that doesn't exist", async () => {
    const notImageResponse = await requestStandaloneAPI<{ error: string }>(
      adminStandaloneAccessToken,
      {
        body: { data: [{ contentType: 'text/plain', name: 'image.txt' }] },
        method: HttpMethod.POST,
        path: '/profileImageUploads/bulk'
      }
    );
    expect(notImageResponse.status).toEqual(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    expect(notImageResponse.body.error).toEqual(
      'The file "image.txt" isn\'t an image.'
    );
    const noExtensionResponse = await requestStandaloneAPI<{ error: string }>(
      adminStandaloneAccessToken,
      {
        body: { data: [{ contentType: 'image/png', name: 'image' }] },
        method: HttpMethod.POST,
        path: '/profileImageUploads/bulk'
      }
    );
    expect(noExtensionResponse.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(noExtensionResponse.body.error).toEqual(
      'The file name "image" has no extension.'
    );
    const unknownStatusResponse = await requestStandaloneAPI(
      adminStandaloneAccessToken,
      {
        body: { data: { status: 'published' }, filters: { id: 'missing' } },
        method: HttpMethod.PATCH,
        path: '/profileImageUploads'
      }
    );
    expect(unknownStatusResponse.status).toEqual(HttpStatus.BAD_REQUEST);
    const missingUploadResponse = await requestStandaloneAPI<{ error: string }>(
      adminStandaloneAccessToken,
      {
        body: { data: { status: 'uploaded' }, filters: { id: 'missing' } },
        method: HttpMethod.PATCH,
        path: '/profileImageUploads'
      }
    );
    expect(missingUploadResponse.status).toEqual(HttpStatus.NOT_FOUND);
    expect(missingUploadResponse.body.error).toEqual(
      "The profile image upload doesn't exist."
    );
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
