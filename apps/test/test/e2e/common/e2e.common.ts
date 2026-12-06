/* oxlint-disable eslint/no-use-before-define -- The functions are sorted alphabetically. */

import { spawn } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as net from 'node:net';
import * as path from 'node:path';
import process from 'node:process';

import { HttpStatus } from '@nestjs/common';

import { type GenericObject, HttpMethod } from '@node-c/core';

import * as dotenv from 'dotenv';
import { Cluster, Redis } from 'ioredis';
import * as mysql from 'mysql2/promise';
import { expect } from 'vitest';

import {
  TestCourse,
  TestCourseListResponseBody,
  TestCoursePageResponseBody,
  TestEntityAuditLog,
  TestRedisModuleCase,
  TestRedisStoreSummary,
  TestRedisTopology,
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
export const REDIS_SENTINEL_MASTER_NAME = 'mymaster';
const REDIS_TOPOLOGY_COURSE_COUNT = 12;
// above the DB course ids, since the audit log entries of every data service are looked up by the course id alone
const REDIS_TOPOLOGY_FIRST_COURSE_ID = 1001;
export const REDIS_TOPOLOGY_COURSE_IDS = Array.from(
  { length: REDIS_TOPOLOGY_COURSE_COUNT },
  (_, index) => REDIS_TOPOLOGY_FIRST_COURSE_ID + index
);
export const REDIS_TOPOLOGY_MODULE_CASES: TestRedisModuleCase[] = [
  {
    dataServiceName: 'cacheCluster',
    expectedStoreSummary: { coursesExpire: true, nodesWithCourses: 3 },
    storeKeyPrefix: 'store-cache-cluster',
    topology: TestRedisTopology.Cluster,
    useHashmap: false
  },
  {
    dataServiceName: 'cacheClusterHashmap',
    expectedStoreSummary: { coursesExpire: true, nodesWithCourses: 1 },
    storeKeyPrefix: 'store-cache-cluster-hashmap',
    topology: TestRedisTopology.Cluster,
    useHashmap: true
  },
  {
    dataServiceName: 'cacheSentinel',
    expectedStoreSummary: { coursesExpire: true, nodesWithCourses: 1 },
    storeKeyPrefix: 'store-cache-sentinel',
    topology: TestRedisTopology.Sentinel,
    useHashmap: false
  },
  {
    dataServiceName: 'cacheSentinelHashmap',
    expectedStoreSummary: { coursesExpire: true, nodesWithCourses: 1 },
    storeKeyPrefix: 'store-cache-sentinel-hashmap',
    topology: TestRedisTopology.Sentinel,
    useHashmap: true
  }
];
const COURSE_BOOKMARKS_HASH_NAME = 'store-cache-hashmap';
const COURSE_TTL_IN_SECONDS = 3600;
const MILLISECONDS_IN_A_SECOND = 1000;
const REDIS_SCAN_COUNT = 100;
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

export async function connectToCacheHashmap(): Promise<Redis> {
  const envVars = await readEndToEndTestsEnv();
  return new Redis({
    host: envVars.DATA_CACHE_HASHMAP_HOST,
    password: envVars.DATA_CACHE_HASHMAP_PASSWORD,
    port: Number.parseInt(envVars.DATA_CACHE_HASHMAP_PORT, 10),
    username: envVars.DATA_CACHE_HASHMAP_USER
  });
}

export async function connectToRedisCluster(): Promise<Cluster> {
  const envVars = await readEndToEndTestsEnv();
  return new Cluster(
    getRedisNodeList(
      envVars.DATA_CACHE_CLUSTER_HOST,
      envVars.DATA_CACHE_CLUSTER_PORT
    ),
    { redisOptions: { password: envVars.DATA_CACHE_CLUSTER_PASSWORD } }
  );
}

export async function connectToRedisSentinel(): Promise<Redis> {
  const envVars = await readEndToEndTestsEnv();
  return new Redis({
    name: REDIS_SENTINEL_MASTER_NAME,
    password: envVars.DATA_CACHE_SENTINEL_PASSWORD,
    sentinelPassword: envVars.DATA_CACHE_SENTINEL_PASSWORD,
    sentinels: getRedisNodeList(
      envVars.DATA_CACHE_SENTINEL_HOST,
      envVars.DATA_CACHE_SENTINEL_PORT
    )
  });
}

// SCAN on a cluster client runs on a single node, so the keys of a cluster are counted node by node
export async function countRedisKeysPerNode(
  client: Cluster | Redis,
  pattern: string
): Promise<{ keyCount: number; nodesWithKeys: number }> {
  const nodes = client instanceof Cluster ? client.nodes('master') : [client];
  let keyCount = 0;
  let nodesWithKeys = 0;
  for (const node of nodes) {
    const nodeKeys = await scanRedisKeys(node, pattern);
    keyCount += nodeKeys.length;
    if (nodeKeys.length > 0) {
      nodesWithKeys++;
    }
  }
  return { keyCount, nodesWithKeys };
}

// decodes a JWT's payload, without verifying it
export function decodeTokenPayload(token: string): TestTokenPayload {
  const [, payload] = token.split('.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString());
}

export async function deleteStoredCourseBookmarks(
  client: Redis,
  userIds: number[]
): Promise<void> {
  const fields: string[] = [];
  for (const userId of userIds) {
    fields.push(`courseLibraries-${userId}`);
  }
  await client.hdel(COURSE_BOOKMARKS_HASH_NAME, ...fields);
}

// registers an otpauth URI with the auth mock's authenticator app
export function enrollWithAuthMock(otpauthUri: string): Promise<Response> {
  return fetch(`${BASE_URL_AUTH_MOCK}/totp/enrollments`, {
    body: JSON.stringify({ otpauthUri }),
    headers: { 'content-type': 'application/json' },
    method: HttpMethod.POST
  });
}

export async function findAllCourseIds(
  accessToken: string,
  dataServiceName: string
): Promise<number[]> {
  const { body, status } = await requestCourses<TestCourseListResponseBody>(
    BASE_URL_COURSE_PLATFORM_DELEGATED,
    accessToken,
    `?dataServices[]=${dataServiceName}&findAll=true&individualSearch=false`
  );
  expect(status).toEqual(HttpStatus.OK);
  return getCourseIds(body.result.items, true);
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

export async function findCourse(
  accessToken: string,
  dataServiceName: string,
  id: number
): Promise<TestCourse | null> {
  const { body, status } = await requestCourses<{
    result: TestCourse | null;
  }>(
    BASE_URL_COURSE_PLATFORM_DELEGATED,
    accessToken,
    `/item/${id}?dataServices[]=${dataServiceName}`
  );
  expect(status).toEqual(HttpStatus.OK);
  return body.result;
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

export async function findCoursesPage(
  accessToken: string,
  dataServiceName: string,
  query: string
): Promise<TestCoursePageResponseBody['result']> {
  const { body, status } = await requestCourses<TestCoursePageResponseBody>(
    BASE_URL_COURSE_PLATFORM_DELEGATED,
    accessToken,
    `?dataServices[]=${dataServiceName}&${query}`
  );
  expect(status).toEqual(HttpStatus.OK);
  return body.result;
}

// the lessons have no route, so they're read from the DB
export async function findDBLessonIds(name: string): Promise<number[]> {
  const envVars = await readEndToEndTestsEnv();
  const connection = await mysql.createConnection({
    database: envVars.DATA_DB_DATABASE_NAME,
    host: envVars.DATA_DB_HOST,
    password: envVars.DATA_DB_PASSWORD,
    port: Number.parseInt(envVars.DATA_DB_PORT, 10),
    user: envVars.DATA_DB_USER
  });
  try {
    const [rows] = await connection.query<
      (mysql.RowDataPacket & { id: number })[]
    >('select `id` from `lessons` where `name` = ?', [name]);
    const lessonIds: number[] = [];
    for (const row of rows) {
      lessonIds.push(row.id);
    }
    return lessonIds;
  } finally {
    await connection.end();
  }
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

export async function getCourseBookmarksTTL(
  client: Redis,
  userId: number
): Promise<number> {
  const [ttl] = await client.httl(
    COURSE_BOOKMARKS_HASH_NAME,
    'FIELDS',
    1,
    `courseLibraries-${userId}`
  );
  return ttl;
}

export function getCourseIds(
  items: TestCourse[],
  sortById?: boolean
): number[] {
  const ids: number[] = [];
  for (const item of items) {
    ids.push(item.id);
  }
  return sortById ? ids.sort((a, b) => a - b) : ids;
}

export async function getRedisHashSummary(
  client: Cluster | Redis,
  hashName: string
): Promise<TestRedisStoreSummary> {
  const fields = await client.hkeys(hashName);
  const courseFields: string[] = [];
  for (const field of fields) {
    if (field.startsWith('course-')) {
      courseFields.push(field);
    }
  }
  const { nodesWithKeys } = await countRedisKeysPerNode(client, hashName);
  const [fieldTTL] =
    courseFields.length > 0
      ? await client.httl(hashName, 'FIELDS', 1, courseFields[0])
      : [];
  return {
    courseCount: courseFields.length,
    coursesExpire: typeof fieldTTL === 'number' && fieldTTL > 0,
    nodesWithCourses: nodesWithKeys
  };
}

export async function getRedisKeysSummary(
  client: Cluster | Redis,
  storeKeyPrefix: string
): Promise<TestRedisStoreSummary> {
  const { keyCount, nodesWithKeys } = await countRedisKeysPerNode(
    client,
    `${storeKeyPrefix}-course-*`
  );
  const ttl = await client.ttl(
    `${storeKeyPrefix}-course-${REDIS_TOPOLOGY_COURSE_IDS[0]}`
  );
  return {
    courseCount: keyCount,
    coursesExpire: ttl > 0 && ttl <= COURSE_TTL_IN_SECONDS,
    nodesWithCourses: nodesWithKeys
  };
}

// the hosts and ports of the Redis/Valkey env variables are comma-separated lists
export function getRedisNodeList(
  hosts: string,
  ports: string
): { host: string; port: number }[] {
  const hostList = hosts.split(',');
  const portList = ports.split(',');
  const nodeList: { host: string; port: number }[] = [];
  for (let i = 0; i < hostList.length; i++) {
    nodeList.push({
      host: hostList[i],
      port: Number.parseInt(portList[i] || portList[0], 10)
    });
  }
  return nodeList;
}

export async function getStoredCourseBookmarks(
  client: Redis,
  userId: number
): Promise<unknown> {
  const value = await client.hget(
    COURSE_BOOKMARKS_HASH_NAME,
    `courseLibraries-${userId}`
  );
  return value === null ? null : JSON.parse(value);
}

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

export async function requestCourseBookmarks<ResponseBody = GenericObject>(
  accessToken: string,
  options: { body: object; method: HttpMethod; path: string }
): Promise<{ body: ResponseBody; status: number }> {
  const { body, method, path: routePath } = options;
  const response = await fetch(
    `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseBookmarks${routePath}`,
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

export async function requestCoursesWithBody<ResponseBody = GenericObject>(
  baseUrl: string,
  accessToken: string,
  options: { body: object; method: HttpMethod; path: string }
): Promise<{ body: ResponseBody; status: number }> {
  const { body, method, path: routePath } = options;
  const response = await fetch(`${baseUrl}/courses${routePath}`, {
    body: JSON.stringify(body),
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json'
    },
    method: method.toUpperCase()
  });
  return { body: await response.json(), status: response.status };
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

export async function scanRedisKeys(
  client: Redis,
  pattern: string
): Promise<string[]> {
  const keys: string[] = [];
  let cursor = '0';
  do {
    const [nextCursor, stepKeys] = await client.scan(
      cursor,
      'MATCH',
      pattern,
      'COUNT',
      REDIS_SCAN_COUNT
    );
    cursor = nextCursor;
    keys.push(...stepKeys);
  } while (cursor !== '0');
  return keys;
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

export async function setStoredCourseBookmarks(
  client: Redis,
  userId: number,
  value: unknown
): Promise<void> {
  const field = `courseLibraries-${userId}`;
  await client.hset(COURSE_BOOKMARKS_HASH_NAME, field, JSON.stringify(value));
  await client.hexpire(
    COURSE_BOOKMARKS_HASH_NAME,
    COURSE_TTL_IN_SECONDS,
    'FIELDS',
    1,
    field
  );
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

export function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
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
