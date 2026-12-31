/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { parseEnv } from 'node:util';

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { Redis } from 'ioredis';
import { afterAll, describe, expect, it } from 'vitest';

import {
  TestStoredToken,
  TestTokenType,
  TestUserLoginLog,
  TestUserWithPermissions
} from './common/e2e.common.definitions.js';
import {
  BASE_URL_AUTH_MOCK,
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  BASE_URL_SSO,
  connectToCacheAuth,
  decodeTokenPayload,
  findUserByEmail,
  getAuthorizationHeaderParts,
  getStoredTestTokens,
  loginUser,
  readEndToEndTestsEnv,
  signStoredTestToken,
  signTestToken,
  storeTestToken,
  wait
} from './common/e2e.common.js';

describe('NodeC.Apps.Test.CoursePlatformDelegated - admin - login and single-service find', () => {
  let adminAccessToken = '';
  let adminIdToken = '';
  let adminLoginLogs: TestUserLoginLog[] = [];
  let adminRefreshToken = '';
  let adminUserId = 0;
  afterAll(async () => {
    const testUserIds = [
      '999901',
      '999902',
      '999903',
      '999904',
      '999905',
      '999906',
      '999908',
      '999909',
      '999910',
      '999911',
      '999912',
      '999931',
      '999932',
      '999933',
      '999934'
    ];
    const tokenTypes = Object.values(TestTokenType);
    const storeKeys: string[] = [];
    for (const testUserId of testUserIds) {
      for (const tokenType of tokenTypes) {
        storeKeys.push(`store-cache-auth:token:${testUserId}:${tokenType}`);
      }
    }
    const client = await connectToCacheAuth();
    await client.del(...storeKeys);
    await client.quit();
  });
  it('should log the admin user in successfully', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: {
          password: 'AdminPassword'
        },
        filters: { email: 'admin@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('accessToken');
    expect(responseBody).toHaveProperty('idToken');
    expect(responseBody).toHaveProperty('refreshToken');
    adminAccessToken = responseBody.accessToken;
    adminIdToken = responseBody.idToken;
    adminRefreshToken = responseBody.refreshToken;
  });
  it('should issue the tokens with the configured lifetimes', () => {
    const accessTokenPayload = decodeTokenPayload(adminAccessToken);
    const idTokenPayload = decodeTokenPayload(adminIdToken);
    const refreshTokenPayload = decodeTokenPayload(adminRefreshToken);
    // accessTokenExpiryTimeInMinutes is 1, and the id token gets the access token's lifetime
    expect(accessTokenPayload.exp - accessTokenPayload.iat).toEqual(60);
    expect(idTokenPayload.exp - idTokenPayload.iat).toEqual(60);
    // refreshTokenExpiryTimeInHours is 24
    expect(refreshTokenPayload.exp - refreshTokenPayload.iat).toEqual(
      24 * 60 * 60
    );
  });
  it('should keep the issued tokens in the token store for as long as the refresh token is valid', async () => {
    const envVars = parseEnv(
      await fs.readFile(
        path.resolve(import.meta.dirname, '../../envFiles/.endToEndTests.env'),
        'utf8'
      )
    );
    const client = new Redis({
      host: envVars.DATA_CACHE_AUTH_HOST,
      lazyConnect: true,
      password: envVars.DATA_CACHE_AUTH_PASSWORD,
      port: Number.parseInt(envVars.DATA_CACHE_AUTH_PORT!, 10)
    });
    await client.connect();
    const { userId } = decodeTokenPayload(adminAccessToken).data;
    // <Constants.DATA_CACHE_AUTH_STORE_KEY>:<tokens entity storeKey>:<userId>:<type>
    const keyPrefix = `store-cache-auth:token:${userId}`;
    const accessTokenTTL = await client.ttl(`${keyPrefix}:access`);
    const idTokenTTL = await client.ttl(`${keyPrefix}:id`);
    const refreshTokenTTL = await client.ttl(`${keyPrefix}:refresh`);
    client.disconnect();
    // the TTLs are in seconds - the refresh token's lifetime (24 hours) times the storage TTL multipliers (1)
    const expectedTTL = 24 * 60 * 60;
    expect(accessTokenTTL).toBeGreaterThan(expectedTTL - 60);
    expect(accessTokenTTL).toBeLessThanOrEqual(expectedTTL);
    expect(idTokenTTL).toBeGreaterThan(expectedTTL - 60);
    expect(idTokenTTL).toBeLessThanOrEqual(expectedTTL);
    expect(refreshTokenTTL).toBeGreaterThan(expectedTTL - 60);
    expect(refreshTokenTTL).toBeLessThanOrEqual(expectedTTL);
  });
  it('should issue the refresh token with the lifetime of the module config when logging in with rememberUser', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: {
          password: 'AdminPassword'
        },
        filters: { email: 'admin@node-c.com' },
        rememberUser: true
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('refreshToken');
    const refreshTokenPayload = decodeTokenPayload(responseBody.refreshToken);
    // refreshTokenExpiryTimeInHours is 24
    expect(refreshTokenPayload.exp - refreshTokenPayload.iat).toEqual(
      24 * 60 * 60
    );
  });
  // the tokens below are signed with the secrets from the env file, so that their expiry and content can be chosen
  // freely; the user ids don't belong to any user, so that the tokens of the seeded users stay untouched
  it('should return an error with status 401 when calling the API with an expired access token and no refresh token', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const accessToken = signTestToken(
      { data: { userId: 999901 }, exp: now - 60, iat: now - 120, aud, iss },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it("should delete only the expired access token from the user's stored access tokens, keeping their TTL", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const userId = '999911';
    const accessToken = signTestToken(
      { data: { userId }, exp: now - 60, iat: now - 120, aud, iss },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const remainingToken: TestStoredToken = {
      token: 'other-access-token',
      type: TestTokenType.Access,
      userId
    };
    const storeKey = `store-cache-auth:token:${userId}:${TestTokenType.Access}`;
    const client = new Redis({
      host: envVars.DATA_CACHE_AUTH_HOST,
      password: envVars.DATA_CACHE_AUTH_PASSWORD,
      port: Number.parseInt(envVars.DATA_CACHE_AUTH_PORT!, 10)
    });
    await client.set(
      storeKey,
      JSON.stringify([
        { token: accessToken, type: TestTokenType.Access, userId },
        remainingToken
      ]),
      'EX',
      3600
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    const storedTokens = JSON.parse((await client.get(storeKey))!);
    const ttl = await client.ttl(storeKey);
    await client.del(storeKey);
    client.disconnect();
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
    expect(storedTokens).toEqual([remainingToken]);
    expect(ttl).toBeGreaterThan(3500);
  });
  it('should delete the stored refresh tokens of a user when their only refresh token has expired', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const userId = '999912';
    const refreshToken = signTestToken(
      { data: { userId }, exp: now - 60, iat: now - 120, aud, iss },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET
    );
    const accessToken = signTestToken(
      {
        data: { refreshToken, userId },
        exp: now - 60,
        iat: now - 120,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const storeKey = `store-cache-auth:token:${userId}:${TestTokenType.Refresh}`;
    const client = new Redis({
      host: envVars.DATA_CACHE_AUTH_HOST,
      password: envVars.DATA_CACHE_AUTH_PASSWORD,
      port: Number.parseInt(envVars.DATA_CACHE_AUTH_PORT!, 10)
    });
    await client.set(
      storeKey,
      JSON.stringify([
        { token: refreshToken, type: TestTokenType.Refresh, userId }
      ]),
      'EX',
      3600
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken} ${refreshToken}` } }
    );
    const keyExists = await client.exists(storeKey);
    client.disconnect();
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
    expect(keyExists).toEqual(0);
  });
  it('should return an error with status 401 when calling the API with an expired access token without data', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const accessToken = signTestToken(
      { exp: now - 60, iat: now - 120, aud, iss },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should return an error with status 401 when calling the API with an expired access token and a malformed refresh token', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const accessToken = signTestToken(
      {
        data: { refreshToken: 'malformed', userId: 999902 },
        exp: now - 60,
        iat: now - 120,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken} malformed` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should return an error with status 401 when calling the API with an expired access token and an expired refresh token', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const refreshToken = signTestToken(
      { data: { userId: 999903 }, exp: now - 60, iat: now - 120, aud, iss },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET
    );
    const accessToken = signTestToken(
      {
        data: { refreshToken, userId: 999903 },
        exp: now - 60,
        iat: now - 120,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken} ${refreshToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it("should return an error with status 401 when calling the API with an expired access token and a refresh token that isn't the access token's", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const refreshToken = signTestToken(
      { data: { userId: 999904 }, exp: now + 3600, iat: now, aud, iss },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET
    );
    const otherRefreshToken = signTestToken(
      { data: { userId: 999904 }, exp: now + 7200, iat: now, aud, iss },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET
    );
    const accessToken = signTestToken(
      {
        data: { refreshToken: otherRefreshToken, userId: 999904 },
        exp: now - 60,
        iat: now - 120,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken} ${refreshToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should return an error with status 401 when calling the API with a valid access token without data', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const accessToken = signTestToken(
      { exp: now + 60, iat: now, aud, iss },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it("should return an error with status 401 when calling the API with a valid access token of a user that isn't logged in", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const accessToken = signTestToken(
      { data: { userId: 999905 }, exp: now + 60, iat: now, aud, iss },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  // the external tokens below are Okta tokens that have expired - the IAM module verifies them, since
  // processExternalTokensOnVerify is enabled for Okta
  it("should return an error with status 401 when the access token's external token has expired and can't be renewed", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const externalToken = signTestToken(
      {
        aud: BASE_URL_AUTH_MOCK,
        exp: now - 60,
        iat: now - 120,
        iss: BASE_URL_AUTH_MOCK
      },
      'oktaSecret'
    );
    // the auth mock rejects an external refresh token that it didn't sign, so the renewal fails
    const refreshToken = signTestToken(
      {
        data: {
          externalToken: 'externalRefreshToken',
          authService: 'okta',
          userId: 999908
        },
        exp: now + 3600,
        iat: now,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET
    );
    await storeTestToken({
      token: refreshToken,
      type: TestTokenType.Refresh,
      userId: '999908'
    });
    const accessToken = signTestToken(
      {
        data: {
          externalToken,
          authService: 'okta',
          refreshToken,
          userId: 999908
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
      { headers: { authorization: `Bearer ${accessToken} ${refreshToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
    const cacheAuthClient = await connectToCacheAuth();
    const storedRefreshTokens = await getStoredTestTokens(
      cacheAuthClient,
      '999908',
      TestTokenType.Refresh
    );
    await cacheAuthClient.quit();
    expect(storedRefreshTokens).toEqual([]);
  });
  it("should return an error with status 401 when the access token's external token has expired and the refresh token doesn't name the auth service of its external token", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const externalToken = signTestToken(
      {
        aud: BASE_URL_AUTH_MOCK,
        exp: now - 60,
        iat: now - 120,
        iss: BASE_URL_AUTH_MOCK
      },
      'oktaSecret'
    );
    const refreshToken = await signStoredTestToken(
      {
        data: { externalToken: 'externalRefreshToken', userId: 999910 },
        exp: now + 3600,
        iat: now,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET,
      TestTokenType.Refresh
    );
    const accessToken = signTestToken(
      {
        data: {
          externalToken,
          authService: 'okta',
          refreshToken,
          userId: 999910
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
      { headers: { authorization: `Bearer ${accessToken} ${refreshToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it("should return an error with status 401 and delete the stored refresh token when the access token's external token has expired and its auth service has no token grant URL", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const externalToken = signTestToken(
      {
        aud: BASE_URL_AUTH_MOCK,
        exp: now - 60,
        iat: now - 120,
        iss: BASE_URL_AUTH_MOCK
      },
      'oauth2Secret'
    );
    const refreshToken = await signStoredTestToken(
      {
        data: {
          externalToken: 'externalRefreshToken',
          authService: 'oauth2NoScope',
          userId: 999931
        },
        exp: now + 3600,
        iat: now,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET,
      TestTokenType.Refresh
    );
    const accessToken = signTestToken(
      {
        data: {
          externalToken,
          authService: 'oauth2NoScope',
          refreshToken,
          userId: 999931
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
      { headers: { authorization: `Bearer ${accessToken} ${refreshToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
    const cacheAuthClient = await connectToCacheAuth();
    const storedRefreshTokens = await getStoredTestTokens(
      cacheAuthClient,
      '999931',
      TestTokenType.Refresh
    );
    await cacheAuthClient.quit();
    expect(storedRefreshTokens).toEqual([]);
  });
  it("should return an error with status 401 when the access token's external token belongs to an auth service without the audiences, the issuer or the local verification to verify it", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const authServiceNames = [
      'oauth2NoLocalVerification',
      'oauth2NoRedirect',
      'oauth2NoUrls'
    ];
    for (const authServiceName of authServiceNames) {
      const accessToken = signTestToken(
        {
          data: {
            externalToken: 'externalAccessToken',
            authService: authServiceName,
            userId: 999932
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
    }
  });
  it('should return an error with status 401 when an expired access token has no user id and no refresh token', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const accessToken = signTestToken(
      {
        data: { email: 'admin@node-c.com' },
        exp: now - 60,
        iat: now - 120,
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
  it("should return an error with status 401 when an expired access token's stored tokens aren't a list", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const client = await connectToCacheAuth();
    await client.set(
      'store-cache-auth:token:999911:access',
      JSON.stringify({ token: 'notAList' }),
      'EX',
      60
    );
    const accessToken = signTestToken(
      { data: { userId: 999911 }, exp: now - 60, iat: now - 120, aud, iss },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    await client.del('store-cache-auth:token:999911:access');
    await client.quit();
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it("should return an error with status 401 when the access token's external token has expired and the refresh token has no external refresh token", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const externalToken = signTestToken(
      {
        aud: BASE_URL_AUTH_MOCK,
        exp: now - 60,
        iat: now - 120,
        iss: BASE_URL_AUTH_MOCK
      },
      'oktaSecret'
    );
    const refreshToken = await signStoredTestToken(
      { data: { userId: 999909 }, exp: now + 3600, iat: now, aud, iss },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET,
      TestTokenType.Refresh
    );
    const accessToken = signTestToken(
      {
        data: {
          externalToken,
          authService: 'okta',
          refreshToken,
          userId: 999909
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
      { headers: { authorization: `Bearer ${accessToken} ${refreshToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should return a renewed access token and refresh token in the Authorization header when calling the API with an expired access token and its refresh token', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const refreshToken = signTestToken(
      { data: { userId: 999906 }, exp: now + 3600, iat: now, aud, iss },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET
    );
    const accessToken = signTestToken(
      {
        data: { refreshToken, userId: 999906 },
        exp: now - 60,
        iat: now - 120,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    await storeTestToken({
      token: refreshToken,
      type: TestTokenType.Refresh,
      userId: '999906'
    });
    const response = await fetch(`${BASE_URL_SSO}/users`, {
      headers: { authorization: `Bearer ${accessToken} ${refreshToken}` }
    });
    const authorizationHeaderParts = getAuthorizationHeaderParts(response);
    expect(authorizationHeaderParts.length).toEqual(3);
    expect(authorizationHeaderParts[0]).toEqual('Bearer');
    const newAccessTokenPayload = decodeTokenPayload(
      authorizationHeaderParts[1]
    );
    expect(newAccessTokenPayload.data.userId).toEqual(999906);
    expect(newAccessTokenPayload.exp).toBeGreaterThan(now);
    expect(authorizationHeaderParts[1]).not.toEqual(accessToken);
    expect(authorizationHeaderParts[2]).not.toEqual(refreshToken);
    // the user has no user data in the token store, so the request itself isn't authorized
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should renew the tokens in the same second as the login, keep the renewed refresh token in the token store and renew again with it', async () => {
    const envVars = await readEndToEndTestsEnv();
    const loginResponse = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { password: 'AdminPassword' },
        filters: { email: 'admin@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(loginResponse.status).toEqual(HttpStatus.CREATED);
    const { accessToken, refreshToken } = await loginResponse.json();
    const now = Math.floor(Date.now() / 1000);
    const expiredAccessToken = signTestToken(
      { ...decodeTokenPayload(accessToken), exp: now - 60, iat: now - 120 },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const firstRenewalResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${expiredAccessToken} ${refreshToken}`
        }
      }
    );
    expect(firstRenewalResponse.status).toEqual(HttpStatus.OK);
    const firstRenewalTokens =
      getAuthorizationHeaderParts(firstRenewalResponse);
    expect(firstRenewalTokens.length).toEqual(3);
    expect(firstRenewalTokens[2]).not.toEqual(refreshToken);
    const client = await connectToCacheAuth();
    const storedRefreshTokens = await getStoredTestTokens(
      client,
      `${decodeTokenPayload(accessToken).data.userId}`,
      TestTokenType.Refresh
    );
    await client.quit();
    const storedRefreshTokensMap: Record<string, boolean> = {};
    for (const storedRefreshToken of storedRefreshTokens) {
      storedRefreshTokensMap[storedRefreshToken.token] = true;
    }
    expect(
      Object.hasOwn(storedRefreshTokensMap, firstRenewalTokens[2])
    ).toEqual(true);
    expect(Object.hasOwn(storedRefreshTokensMap, refreshToken)).toEqual(false);
    const expiredRenewedAccessToken = signTestToken(
      {
        ...decodeTokenPayload(firstRenewalTokens[1]),
        exp: now - 60,
        iat: now - 120
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const secondRenewalResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${expiredRenewedAccessToken} ${firstRenewalTokens[2]}`
        }
      }
    );
    expect(secondRenewalResponse.status).toEqual(HttpStatus.OK);
    const secondRenewalTokens = getAuthorizationHeaderParts(
      secondRenewalResponse
    );
    expect(secondRenewalTokens.length).toEqual(3);
    expect(secondRenewalTokens[2]).not.toEqual(firstRenewalTokens[2]);
  });
  it("should return an error with status 401 when calling the API with an expired access token and a refresh token that isn't in the token store", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const refreshToken = signTestToken(
      { data: { userId: 999933 }, exp: now + 3600, iat: now, aud, iss },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET
    );
    const accessToken = signTestToken(
      {
        data: { refreshToken, userId: 999933 },
        exp: now - 60,
        iat: now - 120,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken} ${refreshToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
    expect(response.headers.get('authorization')).toBeNull();
  });
  it('should renew the tokens of a user whose stored id token fails verification, without merging the id token', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const refreshToken = await signStoredTestToken(
      { data: { userId: 999934 }, exp: now + 3600, iat: now, aud, iss },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET,
      TestTokenType.Refresh
    );
    await signStoredTestToken(
      { data: { userId: 999934 }, exp: now + 3600, iat: now, aud, iss },
      'notTheIdTokenSecret',
      TestTokenType.Id
    );
    const accessToken = signTestToken(
      {
        data: { refreshToken, userId: 999934 },
        exp: now - 60,
        iat: now - 120,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    const response = await fetch(`${BASE_URL_SSO}/users`, {
      headers: { authorization: `Bearer ${accessToken} ${refreshToken}` }
    });
    const authorizationHeaderParts = getAuthorizationHeaderParts(response);
    expect(authorizationHeaderParts.length).toEqual(3);
    expect(
      decodeTokenPayload(authorizationHeaderParts[1]).data
    ).not.toHaveProperty('email');
  });
  it('should renew the tokens of a user with a stored id token, replace the stored id token and authorize the request', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, data, iss } = decodeTokenPayload(adminAccessToken);
    const userId = String(data.userId);
    const now = Math.floor(Date.now() / 1000);
    const refreshToken = signTestToken(
      { data: { userId: data.userId }, exp: now + 3600, iat: now, aud, iss },
      envVars.DOMAIN_IAM_JWT_REFRESH_SECRET
    );
    const accessToken = signTestToken(
      {
        data: { ...data, refreshToken },
        exp: now - 60,
        iat: now - 120,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET
    );
    await storeTestToken({
      token: refreshToken,
      type: TestTokenType.Refresh,
      userId
    });
    const client = await connectToCacheAuth();
    const idTokensBeforeRenewal = await getStoredTestTokens(
      client,
      userId,
      TestTokenType.Id
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken} ${refreshToken}` } }
    );
    const idTokensAfterRenewal = await getStoredTestTokens(
      client,
      userId,
      TestTokenType.Id
    );
    await client.quit();
    expect(response.status).toEqual(HttpStatus.OK);
    const authorizationHeaderParts = getAuthorizationHeaderParts(response);
    expect(authorizationHeaderParts.length).toEqual(3);
    expect(decodeTokenPayload(authorizationHeaderParts[1]).data.userId).toEqual(
      data.userId
    );
    expect(decodeTokenPayload(authorizationHeaderParts[1]).exp).toBeGreaterThan(
      now
    );
    expect(idTokensBeforeRenewal.length).toBeGreaterThan(0);
    expect(idTokensAfterRenewal.length).toEqual(idTokensBeforeRenewal.length);
    expect(idTokensAfterRenewal).not.toContainEqual(
      idTokensBeforeRenewal[idTokensBeforeRenewal.length - 1]
    );
  });
  it("should keep the user's stored id tokens on a login that issues an id token with the same content, and replace them when the content differs", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, data, iss } = decodeTokenPayload(adminAccessToken);
    const userId = String(data.userId);
    const client = await connectToCacheAuth();
    await loginUser('admin@node-c.com', 'AdminPassword');
    const idTokensBeforeLogin = await getStoredTestTokens(
      client,
      userId,
      TestTokenType.Id
    );
    // two logins in the same second sign the same tokens
    await wait(1100);
    await loginUser('admin@node-c.com', 'AdminPassword');
    const idTokensAfterLogin = await getStoredTestTokens(
      client,
      userId,
      TestTokenType.Id
    );
    const now = Math.floor(Date.now() / 1000);
    const idTokenWithOtherContent = signTestToken(
      {
        data: {
          type: TestTokenType.Id,
          user: { firstName: 'Changed' },
          userId: data.userId
        },
        exp: now + 3600,
        iat: now,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ID_SECRET
    );
    await storeTestToken({
      token: idTokenWithOtherContent,
      type: TestTokenType.Id,
      userId
    });
    await loginUser('admin@node-c.com', 'AdminPassword');
    const idTokensAfterContentChange = await getStoredTestTokens(
      client,
      userId,
      TestTokenType.Id
    );
    await client.quit();
    expect(idTokensAfterLogin.length).toEqual(idTokensBeforeLogin.length + 1);
    expect(idTokensAfterContentChange.length).toEqual(1);
    expect(idTokensAfterContentChange[0].token).not.toEqual(
      idTokenWithOtherContent
    );
  });
  it("should compare the id token of a login with the user's newest stored id token by its createdAt date, and not with the last one in the store", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, data, iss } = decodeTokenPayload(adminAccessToken);
    const userId = String(data.userId);
    const client = await connectToCacheAuth();
    await loginUser('admin@node-c.com', 'AdminPassword');
    const now = Math.floor(Date.now() / 1000);
    const olderIdTokenWithOtherContent = signTestToken(
      {
        data: {
          type: TestTokenType.Id,
          user: { firstName: 'Older' },
          userId: data.userId
        },
        exp: now + 3600,
        iat: now,
        aud,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ID_SECRET
    );
    await storeTestToken({
      createdAt: new Date((now - 3600) * 1000).toISOString(),
      token: olderIdTokenWithOtherContent,
      type: TestTokenType.Id,
      userId
    });
    const idTokensBeforeLogin = await getStoredTestTokens(
      client,
      userId,
      TestTokenType.Id
    );
    // two logins in the same second sign the same tokens
    await wait(1100);
    await loginUser('admin@node-c.com', 'AdminPassword');
    const idTokensAfterLogin = await getStoredTestTokens(
      client,
      userId,
      TestTokenType.Id
    );
    await client.quit();
    const newestIdToken = idTokensAfterLogin[idTokensAfterLogin.length - 1];
    expect(idTokensBeforeLogin[idTokensBeforeLogin.length - 1].token).toEqual(
      olderIdTokenWithOtherContent
    );
    expect(idTokensAfterLogin.length).toEqual(idTokensBeforeLogin.length + 1);
    expect(newestIdToken.createdAt).toEqual(expect.any(String));
    expect(
      new Date(String(newestIdToken.createdAt)).getTime()
    ).toBeGreaterThanOrEqual(now * 1000);
    expect(idTokensAfterLogin).toContainEqual(
      expect.objectContaining({ token: olderIdTokenWithOtherContent })
    );
  });
  it('should throw a not found error when calling a default route that is not enabled in the controller', async () => {
    // the users controller only enables the find, findOne and update routes
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users`,
      {
        body: JSON.stringify({
          data: { email: 'not.created@node-c.com' }
        }),
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.NOT_FOUND);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Not found');
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(HttpStatus.NOT_FOUND);
  });
  it('should return no results if no users are found with the provided filters', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id]=0`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(0);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(0);
  });
  it('should find users in the DB (no options)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(6);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(6);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 6; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should leave the hidden password and TOTP columns out of the users that find returns', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.items).toHaveLength(1);
    const user = responseBody.result.items[0];
    expect(user.id).toEqual(1);
    expect(user).toHaveProperty('email');
    expect(user).not.toHaveProperty('mfaTOTPLastUsedStep');
    expect(user).not.toHaveProperty('mfaTOTPRecoveryCodes');
    expect(user).not.toHaveProperty('mfaTOTPSecret');
    expect(user).not.toHaveProperty('password');
  });
  it('should refuse to select the hidden password column of the users in find', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id]=1&select[]=id&select[]=password`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result.items.0.password');
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody.error).toEqual(
      "The hidden field password can't be selected."
    );
  });
  it('should refuse to select the hidden password column of the users included in the courses', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[id]=1&include[]=users&select[]=id&select[]=users.password`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result.items.0.users.0.password');
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody.error).toEqual(
      "The hidden field users.password can't be selected."
    );
  });
  it('should find users in the DB (pagination, page 1 - implicitly set)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?perPage=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(2);
    expect(responseBody.result.more).toEqual(true);
    expect(responseBody.result.totalCount).toEqual(6);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 2; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find users in the DB (pagination, page 1 - explicitly set)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?page=1&perPage=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(2);
    expect(responseBody.result.more).toEqual(true);
    expect(responseBody.result.totalCount).toEqual(6);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 2; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find users in the DB (pagination, page 2, perPage - implicitly set)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?page=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(2);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(6);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(0);
  });
  it('should find users in the DB (pagination, page 2, perPage - explicitly set)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?page=2&perPage=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(2);
    expect(responseBody.result.perPage).toEqual(2);
    expect(responseBody.result.more).toEqual(true);
    expect(responseBody.result.totalCount).toEqual(6);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 2; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i + 2);
    }
  });
  it('should find users in the DB (sorting)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(6);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(6);
    // check the properties of the returned items - should be ordered by id, desc
    for (let i = 1; i <= 6; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(7 - i);
    }
  });
  it('should find courses in the DB (sorting on multiple fields, including aliased ones)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'orderBy[categoryId]=desc&orderBy[courseTypeId]=asc&orderBy[id]=desc',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(4);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(4);
    // course 4 is the only one with a category (MySQL puts nulls last on desc), then courseTypeId asc, then id desc
    const expectedIds = [4, 2, 1, 3];
    for (const i in expectedIds) {
      expect(responseBody.result.items[i].id).toEqual(expectedIds[i]);
    }
  });
  it('should find courses in the DB (filters - simple, on an aliased field)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[categoryId]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(1);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(1);
    expect(responseBody.result.items[0].id).toEqual(4);
    expect(responseBody.result.items[0].categoryId).toEqual(1);
  });
  it('should find courses in the DB (filters - operator on an aliased field)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[categoryId][$gte]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(1);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(1);
    expect(responseBody.result.items[0].id).toEqual(4);
  });
  it('should find courses in the DB (filters - aliased field inside a top-level $or operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'filters[$or][0][categoryId]=1&filters[$or][1][id]=1',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(2);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    // check the properties of the returned items - should be ordered by id, asc
    const expectedIds = [1, 4];
    for (const i in expectedIds) {
      expect(responseBody.result.items[i].id).toEqual(expectedIds[i]);
    }
  });
  it('should find users in the DB (filters - simple)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(1);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(1);
    // check the properties of the returned item
    expect(responseBody.result.items[0].id).toEqual(1);
  });
  it('should find users in the DB (filters - array of items)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?` +
        'filters[id][]=1&filters[id][]=2&filters[id][]=3&filters[id][]=4&',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(4);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(4);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 4; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - $like operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[email][$like]=${encodeURIComponent('%node-c.com%')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(6);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(6);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 6; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - array of items + $like operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?` +
        'filters[id][]=1&filters[id][]=2&filters[id][]=3&filters[id][]=4&' +
        `filters[email][$like]=${encodeURIComponent('%node-c.com%')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(4);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(4);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 4; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters: array of items with a $gt operator inside - demonstrates deeply nested filters capability)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?` +
        'filters[id][0][$not]=24&filters[id][1][$gt]=0&filters[id][2][$lt]=5&' +
        `filters[email][0][$like]=${encodeURIComponent('%node-c.com%')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(6);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(6);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 6; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - top-level $and operator on the same field)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?` +
        'filters[$and][0][id][$gte]=2&filters[$and][1][id][$lte]=4',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(3);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(3);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 2; i <= 4; i++) {
      expect(responseBody.result.items[i - 2].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - top-level $and operator on different fields)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?` +
        'filters[$and][0][accountStatusId]=1&filters[$and][1][hasTakenIntro]=1',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(5);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(5);
    // check the properties of the returned items - should be ordered by id, asc
    const expectedIds = [1, 2, 3, 5, 6];
    for (const i in expectedIds) {
      expect(responseBody.result.items[i].id).toEqual(expectedIds[i]);
    }
  });
  it('should find users in the DB (filters - top-level $and operator on different fields, with a nested $like operator inside)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?` +
        'filters[$and][0][accountStatusId]=1&' +
        `filters[$and][1][email][$like]=${encodeURIComponent('%user%')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(3);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(3);
    // check the properties of the returned items - should be ordered by id, asc
    const expectedIds = [2, 3, 5];
    for (const i in expectedIds) {
      expect(responseBody.result.items[i].id).toEqual(expectedIds[i]);
    }
  });
  it('should find users in the DB (filters - $or operator inside a field)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$or][]=1&filters[id][$or][]=2&filters[id][$or][]=3`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(3);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(3);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 3; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - top-level $or operator on different fields)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[$or][0][id]=1&filters[$or][1][accountStatusId]=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(2);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    // check the properties of the returned items - should be ordered by id, asc
    const expectedIds = [1, 4];
    for (const i in expectedIds) {
      expect(responseBody.result.items[i].id).toEqual(expectedIds[i]);
    }
  });
  it('should find users in the DB (filters - field + top-level $or operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?` +
        'filters[accountStatusId]=1&filters[$or][0][id]=1&filters[$or][1][id]=4',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    // user 4 matches the $or, but not accountStatusId=1 - the field and the $or must be combined with AND
    expect(responseBody.result.totalCount).toEqual(1);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(1);
    expect(responseBody.result.items[0].id).toEqual(1);
  });
  it('should find users in the DB (filters - top-level $and operator + top-level $or operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?` +
        'filters[$and][0][accountStatusId]=1&filters[$and][1][isVerified]=1&' +
        'filters[$or][0][id]=1&filters[$or][1][id][$gte]=4',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    // $and matches users 1, 2, 5 and 6; $or matches users 1, 4, 5 and 6
    expect(responseBody.result.totalCount).toEqual(3);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(3);
    // check the properties of the returned items - should be ordered by id, asc
    const expectedIds = [1, 5, 6];
    for (const i in expectedIds) {
      expect(responseBody.result.items[i].id).toEqual(expectedIds[i]);
    }
  });
  it('should find users in the DB (filters - $ilike operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[email][$ilike]=${encodeURIComponent('%USER0%')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(1);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(1);
    expect(responseBody.result.items[0].id).toEqual(2);
  });
  it('should find users in the DB (filters - $not operator + $ilike operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[email][$not][$ilike]=${encodeURIComponent('%USER%')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(2);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    expect(responseBody.result.items[0].id).toEqual(1);
    expect(responseBody.result.items[1].id).toEqual(6);
  });
  it('should find users in the DB (filters - $not operator inside a field, as a single value)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$not][]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(5);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(5);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 2; i <= 6; i++) {
      expect(responseBody.result.items[i - 2].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - $not operator inside a field, as an array)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$not][]=1&filters[id][$not][]=2&filters[id][$not][]=3`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(3);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(3);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 4; i <= 6; i++) {
      expect(responseBody.result.items[i - 4].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - $gt operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$gt]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(5);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(5);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 2; i <= 6; i++) {
      expect(responseBody.result.items[i - 2].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - $gte operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$gte]=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(5);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(5);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 2; i <= 6; i++) {
      expect(responseBody.result.items[i - 2].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - $lt operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$lt]=5`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(4);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(4);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 4; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - $lte operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$lte]=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(2);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 2; i++) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find users in the DB (filters - $between operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$between][]=2&filters[id][$between][]=4`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(3);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(3);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 2; i <= 4; i++) {
      expect(responseBody.result.items[i - 2].id).toEqual(i);
    }
  });
  it("should throw an error when finding users in the DB with a $between operator that doesn't have exactly 2 values", async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$between][]=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilderService][user]: Invalid params count 1 for $between filter on field $between (alias: id).'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should find users in the DB (filters - $not operator + $gt operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$not][$gt]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.totalCount).toEqual(1);
    expect(responseBody.result.items.length).toEqual(1);
    expect(responseBody.result.items[0].id).toEqual(1);
  });
  it('should find users in the DB (filters - $not operator + $gte operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$not][$gte]=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.totalCount).toEqual(1);
    expect(responseBody.result.items.length).toEqual(1);
    expect(responseBody.result.items[0].id).toEqual(1);
  });
  it('should find users in the DB (filters - $not operator + $lt operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$not][$lt]=5`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.totalCount).toEqual(2);
    expect(responseBody.result.items.length).toEqual(2);
    expect(responseBody.result.items[0].id).toEqual(5);
    expect(responseBody.result.items[1].id).toEqual(6);
  });
  it('should find users in the DB (filters - $not operator + $lte operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$not][$lte]=4`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.totalCount).toEqual(2);
    expect(responseBody.result.items.length).toEqual(2);
    expect(responseBody.result.items[0].id).toEqual(5);
    expect(responseBody.result.items[1].id).toEqual(6);
  });
  it('should find users in the DB (filters - $not operator + $between operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$not][$between][]=2&filters[id][$not][$between][]=5`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.totalCount).toEqual(2);
    expect(responseBody.result.items.length).toEqual(2);
    expect(responseBody.result.items[0].id).toEqual(1);
    expect(responseBody.result.items[1].id).toEqual(6);
  });
  it('should find users in the DB (filters - $contains operator on a JSON field of a relation, and the same with $not)', async () => {
    const allUsersResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?findAll=true&include[]=assignedRoles.permissions`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(allUsersResponse.status).toEqual(HttpStatus.OK);
    const allUsers: TestUserWithPermissions[] = (await allUsersResponse.json())
      .result.items;
    // JSON_CONTAINS on a null value is null, so permissions without resources match neither of the two filters
    const expectedContainsIds: number[] = [];
    const expectedNotContainsIds: number[] = [];
    for (const i in allUsers) {
      const user = allUsers[i];
      const { assignedRoles } = user;
      let hasContaining = false;
      let hasNotContaining = false;
      for (const j in assignedRoles) {
        const { permissions } = assignedRoles[j];
        for (const k in permissions) {
          const { resources } = permissions[k];
          if (resources === null) {
            continue;
          }
          let hasFindOne = false;
          for (const resource of resources) {
            if (resource === 'findOne') {
              hasFindOne = true;
            }
          }
          if (hasFindOne) {
            hasContaining = true;
          } else {
            hasNotContaining = true;
          }
        }
      }
      if (hasContaining) {
        expectedContainsIds.push(user.id);
      }
      if (hasNotContaining) {
        expectedNotContainsIds.push(user.id);
      }
    }
    expect(expectedContainsIds.length).toBeGreaterThan(0);
    const containsResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?findAll=true&include[]=assignedRoles.permissions&` +
        'filters[assignedRoles.permissions.resources][$contains]=findOne',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(containsResponse.status).toEqual(HttpStatus.OK);
    const containsUsers: TestUserWithPermissions[] = (
      await containsResponse.json()
    ).result.items;
    const containsIds: number[] = [];
    for (const i in containsUsers) {
      containsIds.push(containsUsers[i].id);
    }
    expect(containsIds).toEqual(expectedContainsIds);
    const notContainsResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?findAll=true&include[]=assignedRoles.permissions&` +
        'filters[assignedRoles.permissions.resources][$not][$contains]=findOne',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(notContainsResponse.status).toEqual(HttpStatus.OK);
    const notContainsUsers: TestUserWithPermissions[] = (
      await notContainsResponse.json()
    ).result.items;
    const notContainsIds: number[] = [];
    for (const i in notContainsUsers) {
      notContainsIds.push(notContainsUsers[i].id);
    }
    expect(notContainsIds).toEqual(expectedNotContainsIds);
  });
  it('should find courses in the DB (filters - top-level $or operator on a field of the course and a field of an included relation)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?include[]=courseType&` +
        `filters[$or][courseType.name]=${encodeURIComponent('Members Only')}&` +
        `filters[$or][name]=${encodeURIComponent('Cooking: Beginners')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.items.length).toEqual(2);
    expect(responseBody.result.items[0].id).toEqual(1);
    expect(responseBody.result.items[0].courseType.name).toEqual('Free');
    expect(responseBody.result.items[1].id).toEqual(3);
    expect(responseBody.result.items[1].courseType.name).toEqual(
      'Members Only'
    );
  });
  it('should throw an error when finding users in the DB with an operator directly inside a top-level $and operator', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[$and][$like]=admin%25`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilderService][user]: Invalid nested operators: $and + $like'
    );
  });
  it('should throw an error when finding users in the DB with a $not operator + an operator other than $between on a simple array', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$not][$gt][]=1&filters[id][$not][$gt][]=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toContain('$not $in operator already active.');
  });
  it('should throw an error when finding users in the DB with an operator other than $or or $between on a simple array', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$gt][]=1&filters[id][$gt][]=2`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilderService][user]: Invalid operator $gt filter on field $gt (alias: id) - $in operator already active.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw an error when finding users in the DB with nested filters under an operator other than $and, $or or $not', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$gt][$lt]=5`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilderService][user]: Invalid nesting under operator $gt: only $and, $or and $not can contain nested filters.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw an error when finding users in the DB with an operator directly inside a top-level $or operator', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[$or][$like]=${encodeURIComponent('%node-c%')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilderService][user]: Invalid nested operators: $or + $like'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw an error when finding users in the DB with a $not operator nested under another $not operator', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$not][$not]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilderService][user]: Invalid nesting of $not under $not.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw an error when finding users in the DB with an operator that is not allowed under $not', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id][$not][$or][]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilderService][user]: Invalid filter $or under $not: allowed values are $like, $ilike, $between, $gt, $gte, $lt, $lte and $contains.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw an error when using the $contains operator on a SQLite entity find route', async () => {
    const findAllResponse = await fetch(
      `${BASE_URL_AUTH_MOCK}/users?findAll=true`
    );
    expect(findAllResponse.status).toEqual(HttpStatus.OK);
    const findAllBody = await findAllResponse.json();
    expect(findAllBody.result.items.length).toBeGreaterThan(0);
    const response = await fetch(
      `${BASE_URL_AUTH_MOCK}/users?filters[name][$contains]=Admin`
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilderService][user]: The $contains operator is not supported for SQLite.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(HttpStatus.BAD_REQUEST);
  });
  it('should find all users in the DB if findAll is set to true', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?findAll=true`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(6);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(6);
    // check the properties of the returned items - should be ordered by id, desc
    for (let i = 6; i >= 1; i--) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find all users in the DB if findAll is set to true even if pagination params are set', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?findAll=true&page=2&perPage=30`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(6);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(6);
    // check the properties of the returned items - should be ordered by id, desc
    for (let i = 6; i >= 1; i--) {
      expect(responseBody.result.items[i - 1].id).toEqual(i);
    }
  });
  it('should find courses in the DB (included relations)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?include[]=courseType&include[]=lessons.lessonType`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(4);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(4);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 4; i++) {
      const item = responseBody.result.items[i - 1];
      expect(item.id).toEqual(i);
      expect(item).toHaveProperty('courseType');
      expect(item.courseType.id).toEqual(item.courseTypeId);
      expect(item).toHaveProperty('lessons');
      item.lessons.forEach(
        (lesson: { lessonTypeId: number; lessonType: { id: number } }) => {
          expect(lesson).toHaveProperty('lessonType');
          expect(lesson.lessonType.id).toEqual(lesson.lessonTypeId);
        }
      );
    }
  });
  it('should find courses in the DB (included relations with filters on relations - shallow, include added also)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseType.id]=1&` +
        'include[]=courseType&include[]=lessons.lessonType',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(2);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 2; i++) {
      const item = responseBody.result.items[i - 1];
      expect(item.id).toEqual(i);
      expect(item.courseTypeId).toEqual(1);
      expect(item).toHaveProperty('courseType');
      expect(item.courseType.id).toEqual(item.courseTypeId);
      expect(item).toHaveProperty('lessons');
      item.lessons.forEach(
        (lesson: { lessonTypeId: number; lessonType: { id: number } }) => {
          expect(lesson).toHaveProperty('lessonType');
          expect(lesson.lessonType.id).toEqual(lesson.lessonTypeId);
        }
      );
    }
  });
  it('should find courses in the DB with a filter on an aliased field of an included relation (shallow)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseType.name]=Free&include[]=courseType`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.totalCount).toEqual(2);
    for (let i = 1; i <= 2; i++) {
      const item = responseBody.result.items[i - 1];
      expect(item.id).toEqual(i);
      expect(item.courseType.name).toEqual('Free');
    }
  });
  it('should not find courses in the DB with a filter on an aliased field of an included relation that has no match (shallow)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseType.name]=NotACourseType&include[]=courseType`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.totalCount).toEqual(0);
    expect(responseBody.result.items).toEqual([]);
  });
  it('should throw a forbidden relation error on an attempt to find courses in the DB with a filter on an aliased field of a relation that is not included (shallow)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseType.name]=Free`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilder][course]: Forbidden include item course.courseType (course__courseType).'
    );
  });
  it('should find courses in the DB with a filter on an aliased field of an included relation (deep)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[lessons.courses.categoryId]=1&` +
        'include[]=lessons&include[]=lessons.courses',
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.totalCount).toEqual(1);
    expect(responseBody.result.items[0].id).toEqual(4);
    expect(
      responseBody.result.items[0].lessons[0].courses[0].categoryId
    ).toEqual(1);
  });
  it('should not find courses in the DB with a filter on an aliased field of an included relation that has no match (deep)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[lessons.courses.categoryId]=999&` +
        'include[]=lessons&include[]=lessons.courses',
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.totalCount).toEqual(0);
    expect(responseBody.result.items).toEqual([]);
  });
  it('should throw a forbidden relation error on an attempt to find courses in the DB with a filter on an aliased field of a relation that is not included at level 1 (deep)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[lessons.courses.categoryId]=1&include[]=courseType`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilder][course]: Forbidden include item course.lessons (course__lessons).'
    );
  });
  it('should throw a forbidden relation error on an attempt to find courses in the DB with a filter on an aliased field of a relation that is not included at level 2 (deep)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[lessons.courses.categoryId]=1&include[]=lessons`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilder][course]: Forbidden include item course__lessons.courses (course__lessons__courses).'
    );
  });
  it('should not find courses due to inner join filters in the DB (included relations with filters on relations - shallow, include added also)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseType.id]=175&` +
        'include[]=courseType&include[]=lessons.lessonType',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(0);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(0);
  });
  it('should throw a forbidden relation error on an attempt to find courses in the DB (included relations with filters on relations - shallow, include not added)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseType.id]=1&include[]=lessons.lessonType`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilder][course]: Forbidden include item course.courseType (course__courseType).'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw an error on an attempt to find courses in the DB with an included relation that the course does not have', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?include[]=notARelation`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(responseBody).toHaveProperty('error');
  });
  it('should find courses in the DB (included relations with filters on relations - deep, include added also)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[lessons.lessonType.id]=1&` +
        'include[]=courseType&include[]=lessons&include[]=lessons.lessonType',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(2);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    // check the properties of the returned items - should be ordered by id, asc
    for (let i = 1; i <= 2; i++) {
      const item = responseBody.result.items[i - 1];
      expect(item.id).toEqual(i);
      expect(item).toHaveProperty('courseType');
      expect(item.courseType.id).toEqual(item.courseTypeId);
      expect(item).toHaveProperty('lessons');
      item.lessons.forEach(
        (lesson: { lessonTypeId: number; lessonType: { id: number } }) => {
          expect(lesson.lessonTypeId).toEqual(1);
          expect(lesson).toHaveProperty('lessonType');
          expect(lesson.lessonType.id).toEqual(lesson.lessonTypeId);
        }
      );
    }
  });
  it('should not find courses in the DB due to inner join filters (included relations with filters on relations - deep, include added also)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[lessons.lessonType.id]=1758&` +
        'include[]=courseType&include[]=lessons&include[]=lessons.lessonType',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(0);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(0);
  });
  it('should throw a forbidden relation error on an attempt to find courses in the DB (included relations with filters on relations - deep, include not added at lvl 1)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[lessons.lessonType.id]=1&` +
        'include[]=courseType',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilder][course]: Forbidden include item course.lessons (course__lessons).'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw a forbidden relation error on an attempt to find courses in the DB (included relations with filters on relations - deep, include not added at lvl 2)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[lessons.lessonType.id]=1&` +
        'include[]=courseType&include[]=lessons',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilder][course]: Forbidden include item course__lessons.lessonType (course__lessons__lessonType).'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should find courses in the DB - select specific fields only, including aliased fields', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'filters[id]=4&' +
        'select[]=id&select[]=name&select[]=categoryId',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(1);
    const [item] = responseBody.result.items;
    expect(item.id).toEqual(4);
    expect(item.name).toEqual('Cooking: A Day In Hell With Gordon Ramsey');
    expect(item.categoryId).toEqual(1);
    // non-selected fields must not be returned
    expect(item).not.toHaveProperty('courseTypeId');
    expect(item).not.toHaveProperty('createdAt');
  });
  it('should throw an error when trying to find courses in the DB - full range of options (filters, included relations, ordering), NO multi-data-service search', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'filters[id][$gte]=1&' +
        'filters[id][$lte]=5&' +
        'include[]=lessons&include[]=lessons.lessonType&' +
        'orderBy[id]=desc&' +
        'select[]=id&select[]=courseType.id&select[]=lessons.id',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilder][course]: Forbidden include item course.courseType.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw a forbidden relation error on an attempt to select a field of a relation without any includes', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?select[]=id&select[]=courseType.name`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilder][course]: Forbidden include item course.courseType.'
    );
  });
  it('should throw a forbidden relation error on an attempt to find courses in the DB (select on a relation field - deep, include not added at lvl 2)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'include[]=lessons&' +
        'select[]=id&select[]=lessons.id&select[]=lessons.lessonType.id',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilder][course]: Forbidden include item course__lessons.lessonType.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw a forbidden relation error on an attempt to find courses in the DB (ordered by a field of a relation, include not added)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?orderBy[lessons.id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilder][course]: Forbidden include item course.lessons (course__lessons).'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should find courses in the DB - full range of options (filters, included relations, ordering), NO multi-data-service search', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'filters[courseType.id]=1&' +
        'filters[id][$gte]=1&' +
        'filters[id][$lte]=5&' +
        'include[]=courseType&include[]=lessons&include[]=lessons.lessonType&include[]=courseType&' +
        'orderBy[id]=desc&' +
        'select[]=id&select[]=courseType.id&select[]=lessons.id',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(2);
    expect(responseBody.result.items[0].id).toEqual(2);
    expect(responseBody.result.items[0]).not.toHaveProperty('name');
    expect(responseBody.result.items[0]).toHaveProperty('courseType');
    expect(responseBody.result.items[0].courseType.id).toEqual(1);
    expect(responseBody.result.items[0]).toHaveProperty('lessons');
    expect(responseBody.result.items[0].lessons).toHaveLength(2);
    expect(responseBody.result.items[0].lessons[0].id).toEqual(5);
    expect(responseBody.result.items[0].lessons[1].id).toEqual(6);
    expect(responseBody.result.items[1].id).toEqual(1);
    expect(responseBody.result.items[1]).not.toHaveProperty('name');
    expect(responseBody.result.items[1]).toHaveProperty('courseType');
    expect(responseBody.result.items[1].courseType.id).toEqual(1);
    expect(responseBody.result.items[1]).toHaveProperty('lessons');
    expect(responseBody.result.items[1].lessons).toHaveLength(4);
    expect(responseBody.result.items[1].lessons[0].id).toEqual(1);
    expect(responseBody.result.items[1].lessons[1].id).toEqual(2);
    expect(responseBody.result.items[1].lessons[2].id).toEqual(3);
    expect(responseBody.result.items[1].lessons[3].id).toEqual(4);
  });
  it('should find courses in the DB - full range of options (filters, included relations, ordering) with findAll, NO multi-data-service search', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'filters[courseType.id]=1&' +
        'filters[id][$gte]=1&' +
        'filters[id][$lte]=5&' +
        'findAll=true&' +
        'include[]=courseType&include[]=lessons&include[]=lessons.lessonType&' +
        'orderBy[id]=desc',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    // findAll returns everything on 1 page, without a total count
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(2);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toBeUndefined();
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(2);
    expect(responseBody.result.items[0].id).toEqual(2);
    expect(responseBody.result.items[0]).toHaveProperty('courseType');
    expect(responseBody.result.items[0].courseType.id).toEqual(1);
    expect(responseBody.result.items[0]).toHaveProperty('lessons');
    expect(responseBody.result.items[0].lessons).toHaveLength(2);
    expect(responseBody.result.items[1].id).toEqual(1);
    expect(responseBody.result.items[1]).toHaveProperty('courseType');
    expect(responseBody.result.items[1].courseType.id).toEqual(1);
    expect(responseBody.result.items[1]).toHaveProperty('lessons');
    expect(responseBody.result.items[1].lessons).toHaveLength(4);
  });
  it('should throw an error when searching for courses in the cache if findAll=true and individualSearch is set to true explicitly', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&' +
        'findAll=true&' +
        'individualSearch=true',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    // we expect multiple new items to be created
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[RedisEntityRepositoryServicecourse][Error]: Primary key filters are required when findAll and individualSearchEnabled are enabled in the find method.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(HttpStatus.BAD_REQUEST);
  });
  it('should throw an error when searching for courses in the cache without filters and without findAll', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[RedisEntityRepositoryServicecourse][Error]: Either filters or findAll is required when calling the find method.'
    );
  });
  it('should throw an error when searching for courses in the cache with individualSearch, but without a primary key filter', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&' +
        'findAll=true&' +
        'individualSearch=true&' +
        `filters[name]=${encodeURIComponent('Cooking: Beginners')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[RedisEntityRepositoryServicecourse][Find Error]: The primary key field id is required when individualSearchEnabled is set to true.'
    );
  });
  // the cache is empty until the courses are created in the next file, so the cases below return no items
  it('should find no courses in the cache (findAll, wildcard search by a non-primary key field)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&' +
        'findAll=true&' +
        'individualSearch=false&' +
        `filters[name]=${encodeURIComponent('Cooking: Beginners')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.items).toEqual([]);
  });
  it('should find no courses in the cache (findAll, individualSearch, an array of ids that includes an empty value)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&' +
        'findAll=true&' +
        'individualSearch=true&' +
        'filters[id][]=&filters[id][]=1',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.items).toEqual([]);
  });
  it("should find no courses in the cache (findAll, individualSearch, an id that doesn't exist and a non-primary key field)", async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&' +
        'findAll=true&' +
        'individualSearch=true&' +
        'filters[id]=999999&' +
        `filters[name]=${encodeURIComponent('Cooking: Beginners')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.items).toEqual([]);
  });
  it("should throw an error when searching for courses in a data service that doesn't exist", async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?dataServices[]=nonExistent`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toContain(
      'DataEntityService nonExistent does not exist for DomainEntityService'
    );
  });
  it('should throw an error when searching for login logs in additional data services, since the login logs have none', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?dataServices[]=main&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toContain(
      'No additional DataEntityServices exist for DomainEntityService'
    );
  });
  it('should find users in the DB (pagination, a non-numeric page value is ignored)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?page=abc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.items[0].id).toEqual(1);
  });
  // the login logs cases need at least 2 login logs with different datetimes
  it('should log the admin user in successfully again', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: {
          password: 'AdminPassword'
        },
        filters: { email: 'admin@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('accessToken');
    expect(responseBody).toHaveProperty('idToken');
    expect(responseBody).toHaveProperty('refreshToken');
    adminAccessToken = responseBody.accessToken;
  });
  // the next cases use these results as a benchmark
  it('should find all login logs of the admin user (findAll, sorting)', async () => {
    adminUserId = (await findUserByEmail(adminAccessToken, 'admin@node-c.com'))
      .id;
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('items');
    const items: TestUserLoginLog[] = responseBody.result.items;
    // 1 login from the start of the suite + 1 from the previous case
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(responseBody.result.perPage).toEqual(items.length);
    for (const i in items) {
      expect(Number(items[i].userId)).toEqual(adminUserId);
    }
    // the datetime column has a precision of seconds, so multiple logins can share the same datetime
    for (let i = 1; i < items.length; i++) {
      expect(items[i].datetime >= items[i - 1].datetime).toEqual(true);
    }
    adminLoginLogs = items;
  });
  it('should find login logs of the admin user (no options)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(adminLoginLogs.length > 10);
    expect(responseBody.result.totalCount).toEqual(adminLoginLogs.length);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(
      Math.min(adminLoginLogs.length, 10)
    );
    const items: TestUserLoginLog[] = responseBody.result.items;
    for (const i in items) {
      expect(Number(items[i].userId)).toEqual(adminUserId);
    }
  });
  it('should find login logs of the admin user (pagination, page 1)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?orderBy[datetime]=asc&orderBy[requestId]=asc&page=1&perPage=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(1);
    expect(responseBody.result.more).toEqual(adminLoginLogs.length > 1);
    expect(responseBody.result.totalCount).toEqual(adminLoginLogs.length);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toEqual(adminLoginLogs.slice(0, 1));
  });
  it('should find login logs of the admin user (pagination, page 2)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?orderBy[datetime]=asc&orderBy[requestId]=asc&page=2&perPage=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(2);
    expect(responseBody.result.perPage).toEqual(1);
    expect(responseBody.result.more).toEqual(adminLoginLogs.length > 2);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toEqual(adminLoginLogs.slice(1, 2));
  });
  it('should find all login logs of the admin user if findAll is set to true even if pagination params are set', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&page=2&perPage=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.perPage).toEqual(adminLoginLogs.length);
    expect(responseBody.result.items).toEqual(adminLoginLogs);
  });
  it('should find login logs of the admin user (sorting, desc)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=desc&orderBy[requestId]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    const expectedItems: TestUserLoginLog[] = [];
    for (let i = adminLoginLogs.length - 1; i >= 0; i--) {
      expectedItems.push(adminLoginLogs[i]);
    }
    expect(responseBody.result.items).toEqual(expectedItems);
  });
  it('should find login logs of the admin user (filters - simple)', async () => {
    const { datetime } = adminLoginLogs[adminLoginLogs.length - 1];
    const expectedItems: TestUserLoginLog[] = [];
    for (const i in adminLoginLogs) {
      const item = adminLoginLogs[i];
      if (item.datetime === datetime) {
        expectedItems.push(item);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[requestId]=asc&` +
        `filters[datetime]=${encodeURIComponent(datetime)}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.items).toEqual(expectedItems);
  });
  it('should find login logs of the admin user (filters - simple, on multiple fields)', async () => {
    const { datetime } = adminLoginLogs[adminLoginLogs.length - 1];
    const expectedItems: TestUserLoginLog[] = [];
    for (const i in adminLoginLogs) {
      const item = adminLoginLogs[i];
      if (item.datetime === datetime) {
        expectedItems.push(item);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[requestId]=asc&` +
        `filters[datetime]=${encodeURIComponent(datetime)}&` +
        `filters[userId]=${adminUserId}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.items).toEqual(expectedItems);
  });
  it('should find login logs of the admin user (filters - array of items)', async () => {
    const firstDatetime = adminLoginLogs[0].datetime;
    const lastDatetime = adminLoginLogs[adminLoginLogs.length - 1].datetime;
    const expectedItems: TestUserLoginLog[] = [];
    for (const i in adminLoginLogs) {
      const item = adminLoginLogs[i];
      if (item.datetime === firstDatetime || item.datetime === lastDatetime) {
        expectedItems.push(item);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&` +
        `filters[datetime][]=${encodeURIComponent(firstDatetime)}&` +
        `filters[datetime][]=${encodeURIComponent(lastDatetime)}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.items).toEqual(expectedItems);
  });
  it('should find login logs of the admin user (filters - $gt and $lte operators)', async () => {
    const firstDatetime = adminLoginLogs[0].datetime;
    const lastDatetime = adminLoginLogs[adminLoginLogs.length - 1].datetime;
    const expectedItems: TestUserLoginLog[] = [];
    for (const i in adminLoginLogs) {
      const item = adminLoginLogs[i];
      if (item.datetime > firstDatetime && item.datetime <= lastDatetime) {
        expectedItems.push(item);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&` +
        `filters[datetime][$gt]=${encodeURIComponent(firstDatetime)}&` +
        `filters[datetime][$lte]=${encodeURIComponent(lastDatetime)}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.items).toEqual(expectedItems);
  });
  it('should find login logs of the admin user (filters - $gte and $lt operators)', async () => {
    const firstDatetime = adminLoginLogs[0].datetime;
    const lastDatetime = adminLoginLogs[adminLoginLogs.length - 1].datetime;
    const expectedItems: TestUserLoginLog[] = [];
    for (const i in adminLoginLogs) {
      const item = adminLoginLogs[i];
      if (item.datetime >= firstDatetime && item.datetime < lastDatetime) {
        expectedItems.push(item);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&` +
        `filters[datetime][$gte]=${encodeURIComponent(firstDatetime)}&` +
        `filters[datetime][$lt]=${encodeURIComponent(lastDatetime)}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.items).toEqual(expectedItems);
  });
  it('should find login logs of the admin user (filters - $between operator)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&` +
        `filters[datetime][$between][]=${encodeURIComponent(adminLoginLogs[0].datetime)}&` +
        `filters[datetime][$between][]=${encodeURIComponent(adminLoginLogs[adminLoginLogs.length - 1].datetime)}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    // the range is inclusive and covers all of the items
    expect(responseBody.result.items).toEqual(adminLoginLogs);
  });
  it('should find only the login logs after the first half-second when an administrator filters the login history with millisecond precision', async () => {
    const firstDatetime = adminLoginLogs[0].datetime;
    const lastDatetime = adminLoginLogs[adminLoginLogs.length - 1].datetime;
    const expectedItems: TestUserLoginLog[] = [];
    for (const item of adminLoginLogs) {
      if (item.datetime > firstDatetime) {
        expectedItems.push(item);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&` +
        `filters[datetime][$gte]=${encodeURIComponent(`${firstDatetime}.500`)}&` +
        `filters[datetime][$lte]=${encodeURIComponent(`${lastDatetime}.500`)}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    expect((await response.json()).result.items).toEqual(expectedItems);
  });
  it('should find only the login logs that used MFA, and only the ones that did not, when an administrator filters the login history by MFA', async () => {
    const expectedMfaItems: TestUserLoginLog[] = [];
    const expectedNoMfaItems: TestUserLoginLog[] = [];
    for (const item of adminLoginLogs) {
      if (item.mfaUsed) {
        expectedMfaItems.push(item);
      } else {
        expectedNoMfaItems.push(item);
      }
    }
    const baseUrl = `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc`;
    const headers = {
      authorization: `Bearer ${adminAccessToken}`,
      'content-type': 'application/json'
    };
    const mfaResponse = await fetch(`${baseUrl}&filters[mfaUsed]=true`, {
      headers,
      method: HttpMethod.GET
    });
    const noMfaResponse = await fetch(`${baseUrl}&filters[mfaUsed]=false`, {
      headers,
      method: HttpMethod.GET
    });
    expect(mfaResponse.status).toEqual(HttpStatus.OK);
    expect((await mfaResponse.json()).result.items).toEqual(expectedMfaItems);
    expect(noMfaResponse.status).toEqual(HttpStatus.OK);
    expect((await noMfaResponse.json()).result.items).toEqual(
      expectedNoMfaItems
    );
  });
  it('should find only the login logs that took longer than a given number of seconds when an administrator filters the login history by duration', async () => {
    let longestDurationInSeconds = adminLoginLogs[0].durationInSeconds;
    let shortestDurationInSeconds = adminLoginLogs[0].durationInSeconds;
    for (const item of adminLoginLogs) {
      if (item.durationInSeconds > longestDurationInSeconds) {
        longestDurationInSeconds = item.durationInSeconds;
      }
      if (item.durationInSeconds < shortestDurationInSeconds) {
        shortestDurationInSeconds = item.durationInSeconds;
      }
    }
    const minimumDurationInSeconds =
      (longestDurationInSeconds + shortestDurationInSeconds) / 2;
    const expectedItems: TestUserLoginLog[] = [];
    for (const item of adminLoginLogs) {
      if (item.durationInSeconds > minimumDurationInSeconds) {
        expectedItems.push(item);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&` +
        `filters[durationInSeconds][$gt]=${minimumDurationInSeconds}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    expect(expectedItems.length).toBeGreaterThan(0);
    expect((await response.json()).result.items).toEqual(expectedItems);
  });
  it('should find login logs of the admin user (filters - $not operator inside a field, as a single value)', async () => {
    const excludedDatetime = adminLoginLogs[0].datetime;
    const expectedItems: TestUserLoginLog[] = [];
    for (const i in adminLoginLogs) {
      const item = adminLoginLogs[i];
      if (item.datetime !== excludedDatetime) {
        expectedItems.push(item);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&` +
        `filters[datetime][$not]=${encodeURIComponent(excludedDatetime)}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.items).toEqual(expectedItems);
  });
  it('should find login logs of the admin user (filters - top-level $or operator)', async () => {
    const firstDatetime = adminLoginLogs[0].datetime;
    const lastDatetime = adminLoginLogs[adminLoginLogs.length - 1].datetime;
    const expectedItems: TestUserLoginLog[] = [];
    for (const i in adminLoginLogs) {
      const item = adminLoginLogs[i];
      if (item.datetime === firstDatetime || item.datetime >= lastDatetime) {
        expectedItems.push(item);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&` +
        `filters[$or][0][datetime]=${encodeURIComponent(firstDatetime)}&` +
        `filters[$or][1][datetime][$gte]=${encodeURIComponent(lastDatetime)}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    // the userId filter added by the controller must still apply to all items, despite the top-level $or
    expect(responseBody.result.items).toEqual(expectedItems);
  });
  it('should return no login logs of the admin user if none match the provided filters', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?` +
        `filters[datetime][$lt]=${encodeURIComponent('2000-01-01 00:00:00')}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(10);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.totalCount).toEqual(0);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(0);
  });
  it('should find login logs of the admin user (sorting on multiple fields)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=desc&orderBy[requestId]=desc&orderBy[userId]=asc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    const expectedItems: TestUserLoginLog[] = [];
    for (let i = adminLoginLogs.length - 1; i >= 0; i--) {
      expectedItems.push(adminLoginLogs[i]);
    }
    expect(responseBody.result.items).toEqual(expectedItems);
  });
  it('should find login logs of the admin user with only the selected fields', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&select[]=datetime&select[]=userId`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const expectedItems: Partial<TestUserLoginLog>[] = [];
    for (const adminLoginLog of adminLoginLogs) {
      expectedItems.push({
        datetime: adminLoginLog.datetime,
        userId: adminLoginLog.userId
      });
    }
    expect(responseBody.result.items).toEqual(expectedItems);
  });
  it('should throw an error when trying to find login logs of the admin user with included relations (not implemented for ClickHouse)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?include[]=user`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      'Method ClickHouseSelectQueryBuilder.leftJoinAndSelect not implemented.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should find login logs of the admin user (filters - array of more than 10 items, so that parameter names like _1 and _10 coexist)', async () => {
    const datetimes: string[] = [];
    const datetimesMap: Record<string, boolean> = {};
    for (const i in adminLoginLogs) {
      const { datetime } = adminLoginLogs[i];
      if (!datetimesMap[datetime]) {
        datetimesMap[datetime] = true;
        datetimes.push(datetime);
      }
    }
    // pad the list with datetimes that don't match anything, up to 11 items
    for (let i = 0; datetimes.length < 11; i++) {
      datetimes.push(`2000-01-01 00:00:${i < 10 ? `0${i}` : i}`);
    }
    let datetimesQuery = '';
    for (const i in datetimes) {
      datetimesQuery += `&filters[datetime][]=${encodeURIComponent(datetimes[i])}`;
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc${datetimesQuery}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.items).toEqual(adminLoginLogs);
  });
  it('should throw an error when trying to find login logs of the admin user with an SQL injection attempt in a filter value', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[requestId]=asc&` +
        `filters[datetime]=${encodeURIComponent("2000-01-01'or'1'='1")}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    // the value is sent as a query param, so ClickHouse treats the whole of it as a string and fails to parse it as a datetime,
    // instead of executing the injected condition and returning the stored login logs
    expect(response.status).toEqual(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(responseBody).not.toHaveProperty('result');
    expect(responseBody).toHaveProperty('error');
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(HttpStatus.INTERNAL_SERVER_ERROR);
  });
  it('should throw an error when trying to find login logs of the admin user with an SQL injection attempt in a filter field name', async () => {
    const fieldName = 'datetime`=`datetime`or`1';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?` +
        `filters[${encodeURIComponent(fieldName)}]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    // the parameter name is built from the field name, so the injected characters make it invalid
    expect(responseBody.error).toEqual(
      `Method ClickHouseSelectQueryBuilder.where received an invalid parameter name: userLoginLog___${fieldName}_0.`
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw an error when trying to find login logs of the admin user with an SQL injection attempt in a sorting field', async () => {
    const fieldName = 'datetime,(select(1))';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?` +
        `orderBy[${encodeURIComponent(fieldName)}]=asc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      `Method ClickHouseSelectQueryBuilder.orderBy received an invalid field: userLoginLog.${fieldName}.`
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw an error when trying to find login logs of the admin user with a negative page value (invalid skip count)', async () => {
    // non-numeric values are dropped by the find DTO, so a negative page is used to get a negative skip count - (-1 - 1) * 10
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?page=-1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      'Method ClickHouseSelectQueryBuilder.skip expects a non-negative integer input for skipCount.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should throw an error when trying to find login logs of the admin user with a negative perPage value (invalid take count)', async () => {
    // on page 1 the skip count is 0, so only the take count (perPage + 1) is invalid
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?page=1&perPage=-5`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      'Method ClickHouseSelectQueryBuilder.take expects a non-negative integer input for takeCount.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
  });
  it('should find courses as the admin user when filtering with an escaped relation field name', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[$courseType.name$]=Free&include[]=courseType`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const plainResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseType.name]=Free&include[]=courseType`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const plainResponseBody = await plainResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.items.length).toBeGreaterThan(0);
    expect(responseBody.result).toEqual(plainResponseBody.result);
  });
});
