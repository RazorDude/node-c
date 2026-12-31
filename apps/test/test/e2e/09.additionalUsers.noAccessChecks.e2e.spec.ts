import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { beforeAll, describe, expect, it } from 'vitest';

import {
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  loginUser
} from './common/e2e.common.js';

describe('NodeC.Apps.Test.CoursePlatformDelegated - additional users - no access checks', () => {
  let user1AccessToken = '';
  let user3AccessToken = '';
  beforeAll(async () => {
    user1AccessToken = await loginUser('user1@node-c.com', 'User1Password');
    user3AccessToken = await loginUser('user3@node-c.com', 'User3Password');
  });
  // ----
  // -- start of user 3 cases - no access to the module
  // ----
  it('should throw a forbidden error when user 3 tries to find courses, since their only permission is for a different module', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=1`,
      {
        headers: {
          authorization: `Bearer ${user3AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result');
  });
  // ----
  // -- end of user 3 cases
  // ----

  // ###########################################################################################

  // ----
  // -- start of user 1 cases - missing user field data
  // ----
  it('should throw a forbidden error when user 1 tries to find a non-free course, since they have no assigned courses', async () => {
    // there's no courseTypeId filter, so the free courses permission doesn't apply, while the non-free courses
    // one has no assigned courses of user 1 to compare the course id against
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[id]=1`,
      {
        headers: {
          authorization: `Bearer ${user1AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result');
  });
  it('should throw a forbidden error when user 1 tries to find one non-free course, since they have no assigned courses', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/item/1`,
      {
        headers: {
          authorization: `Bearer ${user1AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result');
  });
  it('should throw a forbidden error when user 1 tries to find courses without filters, since they have no assigned courses', async () => {
    // if the missing assigned courses were loaded as an empty array instead, the non-free courses permission would
    // set the id filter to [], which the query builder skips, so all of the courses would be returned with a 200
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${user1AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result');
  });
  // ----
  // -- end of user 1 cases
  // ----
});
