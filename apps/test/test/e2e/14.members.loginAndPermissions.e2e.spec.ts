import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { beforeAll, describe, expect, it } from 'vitest';

import { TestMember, TestTokenType } from './common/e2e.common.definitions.js';
import {
  BASE_URL_COURSE_PLATFORM_MEMBERS,
  connectToCacheStandalone,
  decodeTokenPayload,
  readEndToEndTestsEnv,
  signTestToken
} from './common/e2e.common.js';

// The members API logs in the members of the members table, whose primary key is the email, so the email is both the
// login's search field and the user identifier of the members domain, including in the tokens.
describe('NodeC.Apps.Test.CoursePlatformMembers - login and permissions of a user identified by the email', () => {
  let member0AccessToken = '';
  beforeAll(async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_MEMBERS}/members/auth/userLocal`,
      {
        body: JSON.stringify({
          auth: { password: 'User0Password' },
          filters: { email: 'member0@node-c.com' }
        }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    member0AccessToken = responseBody.accessToken;
  });
  it('should log member 0 in, with the email as the user identifier of the tokens', () => {
    expect(member0AccessToken).toBeTruthy();
    expect(decodeTokenPayload(member0AccessToken).data.userId).toEqual(
      'member0@node-c.com'
    );
  });
  it('should fail to log member 0 in with a wrong password', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_MEMBERS}/members/auth/userLocal`,
      {
        body: JSON.stringify({
          auth: { password: 'WrongPassword' },
          filters: { email: 'member0@node-c.com' }
        }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should fail to log in with an email that no member has', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_MEMBERS}/members/auth/userLocal`,
      {
        body: JSON.stringify({
          auth: { password: 'User0Password' },
          filters: { email: 'nobody@node-c.com' }
        }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it("should find member 0's own data, without the password, with member 0's token", async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_MEMBERS}/members?filters[email]=member0@node-c.com`,
      { headers: { authorization: `Bearer ${member0AccessToken}` } }
    );
    const responseBody: { result: { items: TestMember[] } } =
      await response.json();
    expect(response.status).toEqual(HttpStatus.OK);
    expect(responseBody.result.items).toEqual([
      expect.objectContaining({
        email: 'member0@node-c.com',
        firstName: 'Member',
        lastName: 'Zero',
        roleId: 5
      })
    ]);
    expect(responseBody.result.items[0]).not.toHaveProperty('password');
  });
  it("should forbid member 0 to find member 1's data", async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_MEMBERS}/members?filters[email]=member1@node-c.com`,
      { headers: { authorization: `Bearer ${member0AccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
  });
  // without a stored id token, the authorization can't take the member from it, so it finds the member by the email
  it("should find member 1's own data with an access token of member 1 that has no id token", async () => {
    const envVars = await readEndToEndTestsEnv();
    const now = Math.floor(Date.now() / 1000);
    const accessToken = signTestToken(
      {
        aud: 'coursePlatformMembers',
        data: { authService: 'userLocal', userId: 'member1@node-c.com' },
        exp: now + 60,
        iat: now,
        iss: 'coursePlatformMembers'
      },
      envVars.DOMAIN_COURSE_PLATFORM_MEMBERS_JWT_ACCESS_SECRET
    );
    const client = await connectToCacheStandalone();
    await client.set(
      `store-cache-standalone-token-member1@node-c.com-${TestTokenType.Access}`,
      JSON.stringify([
        {
          createdAt: new Date().toISOString(),
          token: accessToken,
          type: TestTokenType.Access,
          userId: 'member1@node-c.com'
        }
      ]),
      'EX',
      60
    );
    await client.quit();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_MEMBERS}/members?filters[email]=member1@node-c.com`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    const responseBody: { result: { items: TestMember[] } } =
      await response.json();
    expect(response.status).toEqual(HttpStatus.OK);
    expect(responseBody.result.items).toEqual([
      expect.objectContaining({
        email: 'member1@node-c.com',
        lastName: 'One',
        roleId: 5
      })
    ]);
  });
});
