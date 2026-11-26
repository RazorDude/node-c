import { spawn } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import process from 'node:process';

import { HttpStatus } from '@nestjs/common';

import { type GenericObject, HttpMethod } from '@node-c/core';

import * as dotenv from 'dotenv';
import { expect } from 'vitest';

import {
  TestEntityAuditLog,
  TestStartupVariantResult,
  TestTokenPayload,
  TestUser,
  TestUserLoginLog
} from './e2e.common.definitions.js';

export const BASE_URL_COURSE_PLATFORM_DELEGATED = 'http://localhost:2071';
export const BASE_URL_COURSE_PLATFORM_FEDERATED = 'http://localhost:2061';
export const BASE_URL_COURSE_PLATFORM_STANDALONE = 'http://localhost:2051';
export const BASE_URL_OKTA_MOCK = 'http://localhost:2091';
export const BASE_URL_SSO = 'http://localhost:2081';

// initiates an Okta login through the SSO app, logs the user in at the Okta mock, and returns the URL that the Okta
// mock redirects to - the SSO app's callback, with the code and state (or an error) in the query; mockQuery has the
// Okta mock's own query params, which change its token response (see the Okta mock's authorize DTO)
export async function authorizeWithOktaMock(
  loginHint: string,
  mockQuery = '',
  authType = 'okta'
): Promise<URL> {
  const initiateResponse = await fetch(
    `${BASE_URL_SSO}/users/auth/${authType}`,
    {
      body: JSON.stringify({ auth: {} }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    }
  );
  expect(initiateResponse.status).toEqual(HttpStatus.CREATED);
  const { authorizationCodeRequestURL } = await initiateResponse.json();
  const authorizeResponse = await fetch(
    `${authorizationCodeRequestURL}&login_hint=${encodeURIComponent(loginHint)}${mockQuery}`,
    { redirect: 'manual' }
  );
  expect(authorizeResponse.status).toEqual(HttpStatus.FOUND);
  return new URL(authorizeResponse.headers.get('location')!);
}

// decodes a JWT's payload, without verifying it
export function decodeTokenPayload(token: string): TestTokenPayload {
  const [, payload] = token.split('.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString());
}

export async function findCourseAuditLogs(
  accessToken: string,
  entityPrimaryKeyValue: string,
  action: string
): Promise<TestEntityAuditLog[]> {
  const response = await fetch(
    `${BASE_URL_COURSE_PLATFORM_DELEGATED}/entityAuditLogs?findAll=true&orderBy[datetime]=asc&` +
      'filters[entityName]=course&' +
      `filters[entityPrimaryKeyValue]=${encodeURIComponent(entityPrimaryKeyValue)}&` +
      `filters[action]=${action}`,
    {
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json'
      },
      method: HttpMethod.GET
    }
  );
  expect(response.status).toEqual(HttpStatus.OK);
  const responseBody = await response.json();
  return responseBody.result.items;
}

// finds all login logs visible to the user of the access token, ordered by datetime
export async function findAllUserLoginLogs(
  accessToken: string
): Promise<TestUserLoginLog[]> {
  const response = await fetch(
    `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc`,
    {
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json'
      },
      method: HttpMethod.GET
    }
  );
  expect(response.status).toEqual(HttpStatus.OK);
  const responseBody = await response.json();
  return responseBody.result.items;
}

// sends a GET request to the courses routes of an API and returns the response's status and body
export async function requestCourses(
  baseUrl: string,
  accessToken: string,
  pathAndQuery: string
): Promise<{ body: GenericObject; status: number }> {
  const response = await fetch(`${baseUrl}/courses${pathAndQuery}`, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json'
    },
    method: HttpMethod.GET
  });
  return { body: await response.json(), status: response.status };
}

export async function findUserByEmail(
  accessToken: string,
  email: string
): Promise<TestUser> {
  const response = await fetch(
    `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[email]=${encodeURIComponent(email)}`,
    {
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json'
      },
      method: HttpMethod.GET
    }
  );
  expect(response.status).toEqual(HttpStatus.OK);
  const responseBody = await response.json();
  return responseBody.result.items[0];
}

// logs a user in through the SSO app and returns the access token
export async function loginUser(
  email: string,
  password: string
): Promise<string> {
  const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
    body: JSON.stringify({
      auth: { password },
      filters: { email }
    }),
    headers: { 'content-type': 'application/json' },
    method: HttpMethod.POST
  });
  expect(response.status).toEqual(HttpStatus.CREATED);
  const responseBody = await response.json();
  return responseBody.accessToken;
}

export async function readEndToEndTestsEnv(): Promise<Record<string, string>> {
  return dotenv.parse(
    (
      await fs.readFile(
        path.resolve(
          import.meta.dirname,
          '../../../envFiles/.endToEndTests.env'
        )
      )
    ).toString()
  );
}

// NODE_V8_COVERAGE is always set, so that the process' coverage is collected together with that of the running apps.
// V8 only writes the coverage when the process exits on its own, so on timeout the process gets a SIGINT, which it must
// handle by exiting (apps/test/src/main.ts does).
export function runStartupVariant(
  scriptName: string,
  env: Record<string, string>,
  timeoutMs?: number
): Promise<TestStartupVariantResult> {
  return new Promise<TestStartupVariantResult>((resolve) => {
    let processOutput = '';
    const appProcess = spawn(
      'node',
      [
        path.resolve(
          import.meta.dirname,
          `../../../dist/scripts/${scriptName}.js`
        )
      ],
      {
        env: {
          ...env,
          NODE_V8_COVERAGE: path.resolve(
            import.meta.dirname,
            '../../../../../coverage/results-data'
          ),
          PATH: process.env.PATH
        }
      }
    );
    let timeout: NodeJS.Timeout | undefined;
    if (timeoutMs) {
      timeout = setTimeout(() => {
        appProcess.kill('SIGINT');
      }, timeoutMs);
    }
    appProcess.stdout.on('data', (data: Buffer) => {
      processOutput += data.toString();
    });
    appProcess.stderr.on('data', (data: Buffer) => {
      processOutput += data.toString();
    });
    appProcess.on('exit', (code) => {
      clearTimeout(timeout);
      resolve({ exitCode: code, output: processOutput });
    });
  });
}

// for malformed requests, which fetch can't send
export function sendRawHttpRequest(
  port: number,
  rawRequest: string
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    let responseData = '';
    const socket = net.connect(port, 'localhost', () => {
      socket.write(rawRequest);
    });
    socket.on('data', (data: Buffer) => {
      responseData += data.toString();
    });
    socket.on('end', () => {
      resolve(responseData);
    });
    socket.on('error', reject);
  });
}

// signs a token the same way the IAM module does (HS256), so that the tests can choose its expiry and content
export function signTestToken(payload: GenericObject, secret: string): string {
  const header = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' })
  ).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}
