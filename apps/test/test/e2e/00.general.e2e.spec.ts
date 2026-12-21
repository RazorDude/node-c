/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import * as net from 'node:net';

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { describe, expect, it } from 'vitest';

import {
  BASE_URL_SSO,
  readEndToEndTestsEnv,
  runStartupVariant,
  sendRawHttpRequest
} from './common/e2e.common.js';
import { DataModuleVariant } from './scripts/startWithDataModuleVariant.definitions.js';
import { RedisSchemaVariant } from './scripts/startWithRedisSchemaVariant.definitions.js';

const SSO_PORT = 2081;

// Course Platform (Delegated) only;
// TODO: allowed relations fields parsing
// TODO: redis - array-based and object-based storage with interal primary keys, hashmap methods
// TODO: refresh token flow
// TODO: oauth2 auth, okta auth
// TODO: sentinel and cluster suites
// TODO: valkey - full suites (same as redis)
// TODO: other apps' suites
describe('NodeC.Apps.Test.CoursePlatformDelegated - general checks', () => {
  // TODO: make this error 404 in the future
  it('should return an error with status 401 when calling non-existent routes', async () => {
    const response = await fetch(BASE_URL_SSO);
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should return an error with status 401 when calling non-implemented routes', async () => {
    const response = await fetch(`${BASE_URL_SSO}/tokens`);
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  // TODO: make sure query params are ignored in the originalUrl
  it('should throw a bad request error when trying to issue an access token without the auth field (invalid body vs dto)', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        filters: { email: 'admin@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toContain(
      'auth should not be null or undefined'
    );
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should throw a bad request error when trying to issue an access token with an empty email filter (invalid body vs dto)', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { password: 'AdminPassword' },
        filters: { email: '' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toContain('filters.email should not be empty');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should throw a bad request error when trying to issue an access token with a non-string password (invalid body vs dto)', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { password: 12_345 },
        filters: { email: 'admin@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toContain('auth.password must be a string');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should fail to issue an access token for an email that doesn't exist", async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { password: 'AdminPassword' },
        filters: { email: 'nobody@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should fail to issue an access token for an existing email with a wrong password', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { password: 'WrongPassword' },
        filters: { email: 'admin@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should fail to issue an access token for an existing email with another user's password", async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { password: 'User0Password' },
        filters: { email: 'admin@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should fail to issue an access token for an existing email without a password', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: {},
        filters: { email: 'admin@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should fail to issue an access token without an email filter', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { password: 'AdminPassword' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should fail to issue an access token with an auth type that has no auth service', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/notConfigured`, {
      body: JSON.stringify({ auth: {} }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
  });
  it('should fail to start when a data module has an unsupported RDB type', async () => {
    const { exitCode, output } = await runStartupVariant(
      'startWithUnsupportedRDBType',
      {
        DATA_UNSUPPORTED_DB_MODULE_TYPE: 'RDB',
        DATA_UNSUPPORTED_DB_TYPE: 'oracle'
      }
    );
    expect(exitCode).not.toEqual(0);
    expect(output).toContain('Unsupported RDB type "oracle"');
  }, 60000);
  it('should fail to start the startup variant scripts without a variant', async () => {
    const scripts = [
      { name: 'startWithAppVariant', variantEnvKey: 'APP_VARIANT' },
      {
        name: 'startWithDataModuleVariant',
        variantEnvKey: 'DATA_MODULE_VARIANT'
      },
      {
        name: 'startWithRedisSchemaVariant',
        variantEnvKey: 'REDIS_SCHEMA_VARIANT'
      },
      {
        name: 'startWithRedisStoreVariant',
        variantEnvKey: 'REDIS_STORE_VARIANT'
      }
    ];
    for (const i in scripts) {
      const { name, variantEnvKey } = scripts[i];
      const { exitCode, output } = await runStartupVariant(name, {}, 5000);
      expect(exitCode).not.toEqual(0);
      expect(output).toContain(`Unknown ${variantEnvKey}`);
    }
  }, 60000);
  it('should fail to start when an isArray Redis schema has no isInnerPrimary column', async () => {
    const { exitCode, output } = await runStartupVariant(
      'startWithRedisSchemaVariant',
      {
        DATA_REDIS_SCHEMA_VARIANT_HOST: '127.0.0.1',
        DATA_REDIS_SCHEMA_VARIANT_MODULE_TYPE: 'NOSQL',
        DATA_REDIS_SCHEMA_VARIANT_PORT: '1',
        REDIS_SCHEMA_VARIANT: RedisSchemaVariant.IsArrayWithoutInnerPrimary
      },
      10000
    );
    expect(exitCode).not.toEqual(0);
    expect(output).toContain(
      'At schema "schemaVariantItem": isArray schemas require at least one isInnerPrimary column.'
    );
  }, 60000);
  it('should keep the stored Redis entry when a save with the doNothing onConflict option finds it', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { exitCode, output } = await runStartupVariant(
      'startWithRedisSchemaVariant',
      {
        DATA_REDIS_SCHEMA_VARIANT_HOST: envVars.DATA_CACHE_STANDALONE_HOST,
        DATA_REDIS_SCHEMA_VARIANT_MODULE_TYPE: 'NOSQL',
        DATA_REDIS_SCHEMA_VARIANT_PASSWORD:
          envVars.DATA_CACHE_STANDALONE_PASSWORD,
        DATA_REDIS_SCHEMA_VARIANT_PORT: envVars.DATA_CACHE_STANDALONE_PORT,
        REDIS_SCHEMA_VARIANT: RedisSchemaVariant.DoNothingOnConflict
      },
      20000
    );
    expect(exitCode).toEqual(0);
    expect(output).toContain('Kept item: {"id":1,"name":"first"}');
  }, 60000);
  it('should set the current date on the missing isCreationDate columns and on the isUpdateDate columns of the saved Redis entries, keep the creation date and move the update date on an update, and keep a given creation date', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { exitCode, output } = await runStartupVariant(
      'startWithRedisSchemaVariant',
      {
        DATA_REDIS_SCHEMA_VARIANT_HOST: envVars.DATA_CACHE_STANDALONE_HOST,
        DATA_REDIS_SCHEMA_VARIANT_MODULE_TYPE: 'NOSQL',
        DATA_REDIS_SCHEMA_VARIANT_PASSWORD:
          envVars.DATA_CACHE_STANDALONE_PASSWORD,
        DATA_REDIS_SCHEMA_VARIANT_PORT: envVars.DATA_CACHE_STANDALONE_PORT,
        REDIS_SCHEMA_VARIANT: RedisSchemaVariant.DateColumns
      },
      20000
    );
    expect(exitCode).toEqual(0);
    expect(output).toContain(
      'Created item has a creation date: true, update date equal to it: true'
    );
    expect(output).toContain(
      'Updated item: second, creation date kept: true, update date moved forward: true'
    );
    expect(output).toContain('Given creation date: 2020-01-01T00:00:00.000Z');
  }, 60000);
  // the Redis store variants are in apps/test/test/e2e/scripts/startWithRedisStoreVariant.ts - none of them can connect
  it('should start when the Redis store fails to connect and failOnConnectionError is false', async () => {
    const variantsEnv: Record<string, string>[] = [
      {
        DATA_REDIS_STORE_VARIANT_HOST: '127.0.0.1,127.0.0.2',
        DATA_REDIS_STORE_VARIANT_PORT: '1',
        REDIS_STORE_VARIANT: 'clusterContinue'
      },
      {
        DATA_REDIS_STORE_VARIANT_HOST: '127.0.0.1',
        DATA_REDIS_STORE_VARIANT_PORT: '1',
        DATA_REDIS_STORE_VARIANT_SENTINEL_PASSWORD: 'sentinelPassword',
        REDIS_STORE_VARIANT: 'sentinelContinue'
      },
      {
        DATA_REDIS_STORE_VARIANT_HOST: '127.0.0.1',
        DATA_REDIS_STORE_VARIANT_PASSWORD: 'password',
        DATA_REDIS_STORE_VARIANT_PORT: '1',
        REDIS_STORE_VARIANT: 'sentinelWithPasswordContinue'
      },
      { REDIS_STORE_VARIANT: 'standaloneContinue' }
    ];
    for (const i in variantsEnv) {
      const { exitCode, output } = await runStartupVariant(
        'startWithRedisStoreVariant',
        { ...variantsEnv[i], DATA_REDIS_STORE_VARIANT_MODULE_TYPE: 'NOSQL' },
        5000
      );
      expect(exitCode).toEqual(0);
      expect(output).toContain('Error connecting to Redis');
    }
  }, 60000);
  it('should fail to start when the Redis store fails to connect and failOnConnectionError is true', async () => {
    const variantsEnv: Record<string, string>[] = [
      {
        DATA_REDIS_STORE_VARIANT_HOST: '127.0.0.1',
        DATA_REDIS_STORE_VARIANT_PORT: '1',
        REDIS_STORE_VARIANT: 'clusterFail'
      },
      {
        DATA_REDIS_STORE_VARIANT_HOST: '127.0.0.1',
        DATA_REDIS_STORE_VARIANT_PASSWORD: 'password',
        DATA_REDIS_STORE_VARIANT_PORT: '1',
        DATA_REDIS_STORE_VARIANT_USER: 'default',
        REDIS_STORE_VARIANT: 'standaloneFail'
      }
    ];
    for (const i in variantsEnv) {
      const { exitCode } = await runStartupVariant(
        'startWithRedisStoreVariant',
        { ...variantsEnv[i], DATA_REDIS_STORE_VARIANT_MODULE_TYPE: 'NOSQL' },
        5000
      );
      expect(exitCode).not.toEqual(0);
    }
  }, 60000);
  // the data module variants are in apps/test/test/e2e/scripts/startWithDataModuleVariant.ts - the connection settings below
  // have no DB server
  it('should start when a data module fails to connect and failOnConnectionError is false, or when it makes no connection', async () => {
    const variants = [
      DataModuleVariant.ClickHouseContinue,
      DataModuleVariant.PostgresQueryBuilder,
      DataModuleVariant.TypeORMContinue
    ];
    for (const i in variants) {
      const { exitCode } = await runStartupVariant(
        'startWithDataModuleVariant',
        {
          DATA_MODULE_VARIANT: variants[i],
          DATA_VARIANT_DATABASE_NAME: 'variant',
          DATA_VARIANT_HOST: '127.0.0.1',
          DATA_VARIANT_MODULE_TYPE: 'RDB',
          DATA_VARIANT_PASSWORD: 'password',
          DATA_VARIANT_PORT: '1',
          DATA_VARIANT_USER: 'user'
        },
        10000
      );
      expect(exitCode).toEqual(0);
    }
  }, 60000);
  it('should fail to start when a data module fails to connect and failOnConnectionError is true', async () => {
    const variants = [
      DataModuleVariant.ClickHouseFail,
      DataModuleVariant.TypeORMFail
    ];
    for (const i in variants) {
      const { exitCode, output } = await runStartupVariant(
        'startWithDataModuleVariant',
        {
          DATA_MODULE_VARIANT: variants[i],
          DATA_VARIANT_DATABASE_NAME: 'variant',
          DATA_VARIANT_HOST: '127.0.0.1',
          DATA_VARIANT_MODULE_TYPE: 'RDB',
          DATA_VARIANT_PASSWORD: 'password',
          DATA_VARIANT_PORT: '1',
          DATA_VARIANT_USER: 'user'
        },
        10000
      );
      expect(exitCode).not.toEqual(0);
      expect(output).toContain('ECONNREFUSED');
    }
  }, 60000);
  it('should load the TypeORM entity schemas whose export names end with the deprecated "Entity", and warn about each of them', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { exitCode, output } = await runStartupVariant(
      'startWithDataModuleVariant',
      {
        DATA_MODULE_VARIANT: DataModuleVariant.TypeORMDeprecatedEntityName,
        DATA_VARIANT_DATABASE_NAME: envVars.DATA_DB_DATABASE_NAME,
        DATA_VARIANT_HOST: envVars.DATA_DB_HOST,
        DATA_VARIANT_MODULE_TYPE: envVars.DATA_DB_MODULE_TYPE,
        DATA_VARIANT_PASSWORD: envVars.DATA_DB_PASSWORD,
        DATA_VARIANT_PORT: envVars.DATA_DB_PORT,
        DATA_VARIANT_USER: envVars.DATA_DB_USER
      },
      20000
    );
    expect(exitCode).toEqual(0);
    expect(output).toContain(
      '[loadDynamicModules]: The export name "DataModuleVariantItemEntity" ends with "Entity", which is deprecated.'
    );
    expect(output).not.toContain('No metadata');
  }, 30000);
  it('should store the ISO strings of the ClickHouse DateTime columns in UTC in the ClickHouse format, and keep the values that already have that format', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { exitCode, output } = await runStartupVariant(
      'startWithDataModuleVariant',
      {
        DATA_MODULE_VARIANT: DataModuleVariant.ClickHouseDatetimes,
        DATA_VARIANT_DATABASE_NAME: envVars.DATA_AUDIT_DATABASE_NAME,
        DATA_VARIANT_HOST: envVars.DATA_AUDIT_HOST,
        DATA_VARIANT_MODULE_TYPE: envVars.DATA_AUDIT_MODULE_TYPE,
        DATA_VARIANT_PASSWORD: envVars.DATA_AUDIT_PASSWORD,
        DATA_VARIANT_PORT: envVars.DATA_AUDIT_PORT,
        DATA_VARIANT_USER: envVars.DATA_AUDIT_USER
      },
      20000
    );
    expect(exitCode).toEqual(0);
    expect(output).toContain(
      'Created login log datetime: 2026-03-04 03:06:07\n' +
        'Created login log datetime: 2026-03-04 03:06:08\n'
    );
    expect(output).toContain(
      'Found login log datetime: 2026-03-04 03:06:07\n' +
        'Found login log datetime: 2026-03-04 03:06:08\n'
    );
  }, 30000);
  // the app variants are in apps/test/test/e2e/scripts/startWithAppVariant.ts
  it('should start the apps of the start options variants', async () => {
    // the apiAccessControl* and apiAuthorization* variants request their own API once, with an incomplete request pipeline
    const expectedOutputByVariant: Record<string, string> = {
      apiAccessControlWithoutLocals: 'Self request status: 403',
      apiAccessControlWithoutModuleName: 'Self request status: 500',
      apiAuthorizationServiceWithoutMethods: 'Self request status: 500',
      apiAuthorizationWithoutAuthenticationManager: 'Self request status: 401',
      apiAuthorizationWithoutTokenManager: 'Self request status: 401',
      apiNoConfig: 'No API config found',
      apiNoListener: 'No listener configuration found',
      apiStringPort: 'Server listening at 127.0.0.1:2098',
      standalone: 'Standalone created successfully'
    };
    for (const variant in expectedOutputByVariant) {
      const { exitCode, output } = await runStartupVariant(
        'startWithAppVariant',
        {
          API_VARIANT_API_HOSTNAME: '127.0.0.1',
          API_VARIANT_API_MODULE_TYPE: 'HTTP',
          API_VARIANT_API_PORT: '2098',
          APP_VARIANT: variant
        },
        20000
      );
      expect(exitCode).toEqual(0);
      expect(output).toContain(expectedOutputByVariant[variant]);
    }
  }, 200000);
  it('should exit with an error when the test app is started while its ports are taken by the running apps', async () => {
    const { exitCode, output } = await runStartupVariant(
      '../main',
      { NODE_ENV: 'endToEndTests' },
      30000
    );
    expect(exitCode).toEqual(1);
    expect(output).toContain('EADDRINUSE');
  }, 60000);
  it('should fail to issue an access token when an MFA type is provided, but no MFA service is configured for it (initiation step)', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { mfaType: 'local', password: 'AdminPassword' },
        filters: { email: 'admin@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should fail to complete a login when an MFA type is provided, but no MFA service is configured for it (completion step)', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { mfaType: 'local', password: 'AdminPassword' },
        filters: { email: 'admin@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.PATCH.toUpperCase()
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should set the CORS origin header only for allowed origins', async () => {
    const allowedOriginResponse = await fetch(BASE_URL_SSO, {
      headers: { origin: 'localhost' }
    });
    expect(
      allowedOriginResponse.headers.get('access-control-allow-origin')
    ).toEqual('localhost');
    const otherOriginResponse = await fetch(BASE_URL_SSO, {
      headers: { origin: 'example.com' }
    });
    expect(
      otherOriginResponse.headers.get('access-control-allow-origin')
    ).toBeNull();
  });
  it('should respond to preflight requests with status 200 without requiring authorization', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users`, {
      headers: { origin: 'localhost' },
      method: 'OPTIONS'
    });
    expect(response.status).toEqual(HttpStatus.OK);
    expect(response.headers.get('access-control-allow-origin')).toEqual(
      'localhost'
    );
    expect(response.headers.get('access-control-allow-methods')).toEqual(
      'OPTIONS,GET,POST,PUT,PATCH,DELETE'
    );
  });
  it('should respond with a JSON error with status 400 to a malformed request', async () => {
    const responseData = await sendRawHttpRequest(SSO_PORT, 'BAD\r\n\r\n');
    const [statusLine] = responseData.split('\r\n');
    expect(statusLine).toEqual('HTTP/1.1 400 Bad Request');
    const body = JSON.parse(responseData.split('\r\n\r\n')[1]);
    expect(body).toEqual({
      error: 'Bad Request',
      message: 'HPE_INVALID_METHOD',
      statusCode: 400
    });
  });
  it('should respond with an error with status 400 to a request with a malformed JSON body', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: '{"auth":',
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.statusCode).toEqual(HttpStatus.BAD_REQUEST);
  });
  it('should respond with a JSON error with status 431 to a request with headers that are too large', async () => {
    const responseData = await sendRawHttpRequest(
      SSO_PORT,
      `GET /users HTTP/1.1\r\nHost: localhost\r\nX-Large-Header: ${'a'.repeat(20000)}\r\n\r\n`
    );
    const [statusLine] = responseData.split('\r\n');
    expect(statusLine).toEqual('HTTP/1.1 431 Request Header Fields Too Large');
    const body = JSON.parse(responseData.split('\r\n\r\n')[1]);
    expect(body).toEqual({
      error: 'Request Header Fields Too Large',
      message: 'HPE_HEADER_OVERFLOW',
      statusCode: 431
    });
  });
  it('should keep serving requests after a client resets the connection in the middle of a request', async () => {
    await new Promise<void>((resolve) => {
      const socket = net.connect(SSO_PORT, 'localhost', () => {
        socket.write('GET /users HTTP/1.1\r\nHost: localhost\r\n');
        setTimeout(() => {
          socket.resetAndDestroy();
          resolve();
        }, 100);
      });
    });
    const response = await fetch(BASE_URL_SSO);
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
});
