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
export const BASE_URL_AUTH_MOCK = 'http://localhost:2091';
export const BASE_URL_SSO = 'http://localhost:2081';
const MILLISECONDS_IN_A_SECOND = 1000;
const TOTP_MIN_SECONDS_LEFT_IN_STEP = 5;
const TOTP_PERIOD_IN_SECONDS = 30;

// initiates an Okta login through the app at baseUrl (the SSO app by default), logs the user in at the auth mock, and
// returns the URL that the auth mock redirects to - the configured callback, with the code and state (or an error) in
// the query
export async function authorizeWithAuthMock(
  loginHint: string,
  authType = 'okta',
  baseUrl = BASE_URL_SSO
): Promise<URL> {
  const initiateResponse = await fetch(`${baseUrl}/users/auth/${authType}`, {
    body: JSON.stringify({ auth: {} }),
    headers: { 'content-type': 'application/json' },
    method: HttpMethod.POST
  });
  expect(initiateResponse.status).toEqual(HttpStatus.CREATED);
  const { authorizationCodeRequestURL } = await initiateResponse.json();
  const authorizeResponse = await fetch(
    `${authorizationCodeRequestURL}&login_hint=${encodeURIComponent(loginHint)}`,
    { redirect: 'manual' }
  );
  expect(authorizeResponse.status).toEqual(HttpStatus.FOUND);
  return new URL(authorizeResponse.headers.get('location')!);
}

// sends the completion step of a userLocal login with the given auth data
export function completeUserLocalLogin(
  email: string,
  auth: GenericObject,
  baseUrl = BASE_URL_SSO
): Promise<Response> {
  return fetch(`${baseUrl}/users/auth/userLocal`, {
    body: JSON.stringify({ auth, filters: { email } }),
    headers: { 'content-type': 'application/json' },
    method: HttpMethod.PATCH.toUpperCase()
  });
}

// decodes a JWT's payload, without verifying it
export function decodeTokenPayload(token: string): TestTokenPayload {
  const [, payload] = token.split('.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString());
}

// registers an otpauth URI with the auth mock's authenticator app
export function enrollWithAuthMock(otpauthUri: string): Promise<Response> {
  return fetch(`${BASE_URL_AUTH_MOCK}/totp/enrollments`, {
    body: JSON.stringify({ otpauthUri }),
    headers: { 'content-type': 'application/json' },
    method: HttpMethod.POST
  });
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
export async function requestCourses<ResponseBody = GenericObject>(
  baseUrl: string,
  accessToken: string,
  pathAndQuery: string
): Promise<{ body: ResponseBody; status: number }> {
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
// returns the code of an account enrolled in the auth mock's authenticator app
export async function getTOTPCode(
  accountName: string,
  options?: { offsetSteps?: number; timeInSeconds?: number }
): Promise<string> {
  const response = await fetch(`${BASE_URL_AUTH_MOCK}/totp/codes`, {
    body: JSON.stringify({ accountName, ...options }),
    headers: { 'content-type': 'application/json' },
    method: HttpMethod.POST
  });
  expect(response.status).toEqual(HttpStatus.OK);
  const responseBody = await response.json();
  return responseBody.code;
}

// sends the initiation step of a userLocal login with TOTP as the MFA type
export function initiateTOTPLogin(
  email: string,
  password: string,
  baseUrl = BASE_URL_SSO
): Promise<Response> {
  return fetch(`${baseUrl}/users/auth/userLocal`, {
    body: JSON.stringify({
      auth: { mfaType: 'totp', password },
      filters: { email }
    }),
    headers: { 'content-type': 'application/json' },
    method: HttpMethod.POST
  });
}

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
          `../../../dist/e2eScripts/${scriptName}.js`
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

// a code is checked against the time step of the request, so a code fetched at the end of a step could already be
// outdated when the app checks it - this waits for the next step if the current one ends soon
export async function waitForFreshTOTPStep(): Promise<void> {
  const secondsIntoStep =
    (Date.now() / MILLISECONDS_IN_A_SECOND) % TOTP_PERIOD_IN_SECONDS;
  const secondsLeftInStep = TOTP_PERIOD_IN_SECONDS - secondsIntoStep;
  if (secondsLeftInStep < TOTP_MIN_SECONDS_LEFT_IN_STEP) {
    await new Promise((resolve) => {
      setTimeout(resolve, (secondsLeftInStep + 1) * MILLISECONDS_IN_A_SECOND);
    });
  }
}
