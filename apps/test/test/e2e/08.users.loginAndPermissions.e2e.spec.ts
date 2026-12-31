/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { beforeAll, describe, expect, it } from 'vitest';

import { DataCacheHashmapUserTournamentsProgressStatus } from '../../src/data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.definitions.js';

import {
  TestCourse,
  TestCourseRating,
  TestCourseWithCourseType,
  TestEntityAuditLog,
  TestTokenType,
  TestTournament,
  TestUserLoginLog,
  TestUserLoginStatistics,
  TestUserTournamentProgress,
  TestUserWithAssignedCourses
} from './common/e2e.common.definitions.js';
import {
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  BASE_URL_SSO,
  connectToCacheAuth,
  decodeTokenPayload,
  findTournamentId,
  findUserByEmail,
  findUserLoginLogs,
  loginUser,
  readEndToEndTestsEnv,
  requestCourses,
  requestUserTournamentsProgress,
  signStoredTestToken
} from './common/e2e.common.js';

describe('NodeC.Apps.Test.CoursePlatformDelegated - users - login and full range of permissions tests', () => {
  let adminAccessToken = '';
  let adminUserId = 0;
  let user0AccessToken = '';
  let user0Id = 0;
  let user0LoginLogs: TestUserLoginLog[] = [];
  beforeAll(async () => {
    adminAccessToken = await loginUser('admin@node-c.com', 'AdminPassword');
    adminUserId = (await findUserByEmail(adminAccessToken, 'admin@node-c.com'))
      .id;
  });
  it('should log user 0 in successfully', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: {
          password: 'User0Password'
        },
        filters: { email: 'user0@node-c.com' }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('accessToken');
    expect(responseBody).toHaveProperty('idToken');
    expect(responseBody).toHaveProperty('refreshToken');
    user0AccessToken = responseBody.accessToken;
    user0Id = (await findUserByEmail(adminAccessToken, 'user0@node-c.com')).id;
  });
  it("should load user 0 again in the delegated API when their stored id token is gone, and return an error with status 401 in the SSO API, which doesn't load users", async () => {
    const responseWithIdToken = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      user0AccessToken,
      ''
    );
    const storeKey = `store-cache-auth:token:${user0Id}:${TestTokenType.Id}`;
    const client = await connectToCacheAuth();
    const storedIdTokens = await client.getdel(storeKey);
    const response = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      user0AccessToken,
      ''
    );
    const ssoResponse = await fetch(`${BASE_URL_SSO}/users/item/${user0Id}`, {
      headers: { authorization: `Bearer ${user0AccessToken}` }
    });
    await client.set(storeKey, String(storedIdTokens), 'EX', 600);
    await client.quit();
    expect(storedIdTokens).toEqual(expect.any(String));
    expect(responseWithIdToken.status).toEqual(HttpStatus.OK);
    expect(response).toEqual(responseWithIdToken);
    expect(ssoResponse.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  it('should return an error with status 401 in the delegated API when the user of a stored access token does not exist', async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(user0AccessToken);
    const now = Math.floor(Date.now() / 1000);
    const accessToken = await signStoredTestToken(
      { data: { userId: 999947 }, exp: now + 60, iat: now, aud, iss },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET,
      TestTokenType.Access
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      { headers: { authorization: `Bearer ${accessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.UNAUTHORIZED);
  });
  // the authorization point adds the userId filter
  it('should find only the login logs of user 0 when no userId filter is provided', async () => {
    const items = await findUserLoginLogs(user0AccessToken);
    // at least the login from the previous case
    expect(items.length).toBeGreaterThan(0);
    for (const i in items) {
      expect(Number(items[i].userId)).toEqual(user0Id);
    }
    user0LoginLogs = items;
  });
  it('should find the login logs of user 0 when their own userId is provided as a filter', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&filters[userId]=${user0Id}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.items).toEqual(user0LoginLogs);
  });
  it("should find only the login logs of user 0 when an array of userIds, including another user's, is provided as a filter", async () => {
    // the authorization point narrows the array down to the userId of the current user
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc&orderBy[requestId]=asc&` +
        `filters[userId][]=${user0Id}&filters[userId][]=${adminUserId}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.items).toEqual(user0LoginLogs);
  });
  it('should throw a forbidden error when user 0 tries to find the login logs of another user', async () => {
    // the authorization point only allows the userId of the current user in the filters
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&filters[userId]=${adminUserId}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result');
  });
  it('should find only the changes and the login statistics of user 0 when they provide no userId filter or their own userId, and let the admin find them too', async () => {
    const changesUrl = `${BASE_URL_COURSE_PLATFORM_DELEGATED}/entityAuditLogs?findAll=true`;
    const statisticsUrl = `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs/statistics`;
    const user0Headers = { authorization: `Bearer ${user0AccessToken}` };
    const changesResponse = await fetch(changesUrl, { headers: user0Headers });
    expect(changesResponse.status).toEqual(HttpStatus.OK);
    const changes: TestEntityAuditLog[] = (await changesResponse.json()).result
      .items;
    for (const change of changes) {
      expect(Number(change.userId)).toEqual(user0Id);
    }
    const statisticsResponse = await fetch(statisticsUrl, {
      headers: user0Headers
    });
    expect(statisticsResponse.status).toEqual(HttpStatus.OK);
    const statistics: TestUserLoginStatistics = await statisticsResponse.json();
    expect(statistics.loginCount).toEqual(user0LoginLogs.length);
    const accessTokens = [user0AccessToken, adminAccessToken];
    for (const accessToken of accessTokens) {
      const headers = { authorization: `Bearer ${accessToken}` };
      const changesWithUserIdResponse = await fetch(
        `${changesUrl}&filters[userId]=${user0Id}`,
        { headers }
      );
      expect(changesWithUserIdResponse.status).toEqual(HttpStatus.OK);
      expect((await changesWithUserIdResponse.json()).result.items).toEqual(
        changes
      );
      const statisticsWithUserIdResponse = await fetch(
        `${statisticsUrl}?filters[userId]=${user0Id}`,
        { headers }
      );
      expect(statisticsWithUserIdResponse.status).toEqual(HttpStatus.OK);
      expect(await statisticsWithUserIdResponse.json()).toEqual(statistics);
    }
  });
  it('should throw a forbidden error when user 0 tries to find the changes or the login statistics of another user, or the list of users', async () => {
    const paths = [
      `/entityAuditLogs?filters[userId]=${adminUserId}`,
      `/userLoginLogs/statistics?filters[userId]=${adminUserId}`,
      '/users'
    ];
    for (const path of paths) {
      const response = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}${path}`,
        { headers: { authorization: `Bearer ${user0AccessToken}` } }
      );
      expect(response.status).toEqual(HttpStatus.FORBIDDEN);
      const responseBody = await response.json();
      expect(responseBody).not.toHaveProperty('loginCount');
      expect(responseBody).not.toHaveProperty('result');
    }
  });
  it('should let user 0 join tournaments, find the ones they joined, change their progress, count the ones in progress with or without their own userId and leave them, and throw a forbidden error for the joined tournaments and the count of another user', async () => {
    const chessOpenTournamentId = await findTournamentId(
      user0AccessToken,
      'Chess Open'
    );
    const goMastersTournamentId = await findTournamentId(
      user0AccessToken,
      'Go Masters'
    );
    const createResponse = await requestUserTournamentsProgress<{
      result: TestUserTournamentProgress;
    }>(user0AccessToken, {
      body: { data: { progress: 0, tournamentId: chessOpenTournamentId } },
      method: HttpMethod.POST,
      path: ''
    });
    const bulkCreateResponse = await requestUserTournamentsProgress<{
      result: TestUserTournamentProgress[];
    }>(user0AccessToken, {
      body: { data: [{ progress: 0, tournamentId: goMastersTournamentId }] },
      method: HttpMethod.POST,
      path: '/bulk'
    });
    const headers = { authorization: `Bearer ${user0AccessToken}` };
    const joinedResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments/joined`,
      { headers }
    );
    const joinedBody: { result: { items: TestTournament[] } } =
      await joinedResponse.json();
    const otherUserJoinedResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments/joined?filters[userId]=${adminUserId}`,
      { headers }
    );
    const updateResponse = await requestUserTournamentsProgress<{
      result: { count: number };
    }>(user0AccessToken, {
      body: {
        data: { progress: 100 },
        filters: { tournamentId: goMastersTournamentId }
      },
      method: HttpMethod.PATCH,
      path: ''
    });
    const countResponse = await requestUserTournamentsProgress<{
      result: number;
    }>(user0AccessToken, {
      method: HttpMethod.GET,
      path: `/count?filters[status]=${DataCacheHashmapUserTournamentsProgressStatus.InProgress}`
    });
    const ownCountResponse = await requestUserTournamentsProgress<{
      result: number;
    }>(user0AccessToken, {
      method: HttpMethod.GET,
      path: `/count?filters[status]=${DataCacheHashmapUserTournamentsProgressStatus.InProgress}&filters[userId]=${user0Id}`
    });
    const otherUserCountResponse = await requestUserTournamentsProgress(
      user0AccessToken,
      {
        method: HttpMethod.GET,
        path: `/count?filters[userId]=${adminUserId}`
      }
    );
    const joinedTournamentIds = [chessOpenTournamentId, goMastersTournamentId];
    const leaveStatuses: number[] = [];
    for (const tournamentId of joinedTournamentIds) {
      const { status } = await requestUserTournamentsProgress(
        user0AccessToken,
        {
          body: { filters: { tournamentId } },
          method: HttpMethod.DELETE,
          path: ''
        }
      );
      leaveStatuses.push(status);
    }
    expect(createResponse.status).toEqual(HttpStatus.CREATED);
    expect(createResponse.body.result).toEqual({
      progress: 0,
      status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
      tournamentId: chessOpenTournamentId,
      userId: user0Id
    });
    expect(bulkCreateResponse.status).toEqual(HttpStatus.CREATED);
    expect(bulkCreateResponse.body.result).toEqual([
      {
        progress: 0,
        status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
        tournamentId: goMastersTournamentId,
        userId: user0Id
      }
    ]);
    expect(joinedResponse.status).toEqual(HttpStatus.OK);
    expect(joinedBody.result.items).toHaveLength(2);
    expect(joinedBody.result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: chessOpenTournamentId }),
        expect.objectContaining({ id: goMastersTournamentId })
      ])
    );
    expect(otherUserJoinedResponse.status).toEqual(HttpStatus.FORBIDDEN);
    expect(updateResponse.status).toEqual(HttpStatus.OK);
    expect(updateResponse.body.result.count).toEqual(1);
    expect(countResponse.status).toEqual(HttpStatus.OK);
    expect(countResponse.body).toEqual({ result: 1 });
    expect(ownCountResponse.status).toEqual(HttpStatus.OK);
    expect(ownCountResponse.body).toEqual({ result: 1 });
    expect(otherUserCountResponse.status).toEqual(HttpStatus.FORBIDDEN);
    expect(otherUserCountResponse.body).not.toHaveProperty('result');
    expect(leaveStatuses).toEqual([HttpStatus.OK, HttpStatus.OK]);
  });
  it('should count all tournaments of user 0 when the only filter of user 0 is misspelled, and throw a bad request error when the only filter of an administrator is misspelled', async () => {
    const chessOpenTournamentId = await findTournamentId(
      user0AccessToken,
      'Chess Open'
    );
    const createResponse = await requestUserTournamentsProgress(
      user0AccessToken,
      {
        body: { data: { progress: 0, tournamentId: chessOpenTournamentId } },
        method: HttpMethod.POST,
        path: ''
      }
    );
    const misspelledFilterPath = `/count?filters[statuss]=${DataCacheHashmapUserTournamentsProgressStatus.InProgress}`;
    const user0CountResponse = await requestUserTournamentsProgress<{
      result: number;
    }>(user0AccessToken, {
      method: HttpMethod.GET,
      path: misspelledFilterPath
    });
    const adminCountResponse = await requestUserTournamentsProgress(
      adminAccessToken,
      {
        method: HttpMethod.GET,
        path: misspelledFilterPath
      }
    );
    const leaveResponse = await requestUserTournamentsProgress(
      user0AccessToken,
      {
        body: { filters: { tournamentId: chessOpenTournamentId } },
        method: HttpMethod.DELETE,
        path: ''
      }
    );
    expect(createResponse.status).toEqual(HttpStatus.CREATED);
    expect(user0CountResponse.status).toEqual(HttpStatus.OK);
    expect(user0CountResponse.body).toEqual({ result: 1 });
    expect(adminCountResponse.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(adminCountResponse.body).not.toHaveProperty('result');
    expect(leaveResponse.status).toEqual(HttpStatus.OK);
  });
  it("should let user 0 rate a course, read the ratings of another course, change, count and delete their own rating, and throw a forbidden error for a change to the administrator's rating", async () => {
    const url = `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseRatings`;
    const headers = {
      authorization: `Bearer ${user0AccessToken}`,
      'content-type': 'application/json'
    };
    const createResponse = await fetch(url, {
      body: JSON.stringify({ data: { courseId: 3, rating: 4 } }),
      headers,
      method: HttpMethod.POST
    });
    const createBody: { result: TestCourseRating } =
      await createResponse.json();
    const findResponse = await fetch(`${url}?filters[courseId]=2`, {
      headers
    });
    const findBody: { result: { items: TestCourseRating[] } } =
      await findResponse.json();
    const updateResponse = await fetch(url, {
      body: JSON.stringify({ data: { rating: 5 }, filters: { courseId: 3 } }),
      headers,
      method: HttpMethod.PATCH.toUpperCase()
    });
    const updateBody: { result: { count: number } } =
      await updateResponse.json();
    const otherUserUpdateResponse = await fetch(url, {
      body: JSON.stringify({
        data: { rating: 1 },
        filters: { courseId: 2, userId: adminUserId }
      }),
      headers,
      method: HttpMethod.PATCH.toUpperCase()
    });
    const countResponse = await fetch(`${url}/count?filters[courseId]=3`, {
      headers
    });
    const deleteResponse = await fetch(url, {
      body: JSON.stringify({ filters: { courseId: 3 } }),
      headers,
      method: HttpMethod.DELETE.toUpperCase()
    });
    const deleteBody: { result: { count: number } } =
      await deleteResponse.json();
    expect(createResponse.status).toEqual(HttpStatus.CREATED);
    expect(createBody.result).toEqual(
      expect.objectContaining({ courseId: 3, rating: 4, userId: user0Id })
    );
    expect(findResponse.status).toEqual(HttpStatus.OK);
    expect(findBody.result.items).toEqual([
      expect.objectContaining({ courseId: 2, rating: 4, userId: adminUserId })
    ]);
    expect(updateResponse.status).toEqual(HttpStatus.OK);
    expect(updateBody.result.count).toEqual(1);
    expect(otherUserUpdateResponse.status).toEqual(HttpStatus.FORBIDDEN);
    expect(await otherUserUpdateResponse.json()).not.toHaveProperty('result');
    expect(countResponse.status).toEqual(HttpStatus.OK);
    expect(await countResponse.json()).toEqual({ result: 1 });
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    expect(deleteBody.result.count).toEqual(1);
  });
  it('should delete only the own login logs of user 0 at a given time when user 0 sends no userId filter, because the authorization point adds it', async () => {
    const { datetime } = user0LoginLogs[0];
    const adminHeaders = {
      authorization: `Bearer ${adminAccessToken}`,
      'content-type': 'application/json'
    };
    const loginLogsAtDatetimeUrl =
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[requestId]=asc&` +
      `filters[datetime]=${encodeURIComponent(datetime)}`;
    const loginLogsAtDatetimeResponse = await fetch(loginLogsAtDatetimeUrl, {
      headers: adminHeaders,
      method: HttpMethod.GET
    });
    expect(loginLogsAtDatetimeResponse.status).toEqual(HttpStatus.OK);
    const loginLogsAtDatetime: TestUserLoginLog[] = (
      await loginLogsAtDatetimeResponse.json()
    ).result.items;
    const otherUsersLoginLogs: TestUserLoginLog[] = [];
    let user0LoginLogCount = 0;
    for (const loginLog of loginLogsAtDatetime) {
      if (Number(loginLog.userId) === user0Id) {
        user0LoginLogCount++;
        continue;
      }
      otherUsersLoginLogs.push(loginLog);
    }
    expect(user0LoginLogCount).toBeGreaterThan(0);
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { datetime }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    expect(await response.json()).toEqual({
      result: { count: user0LoginLogCount }
    });
    const loginLogsAfterDeleteResponse = await fetch(loginLogsAtDatetimeUrl, {
      headers: adminHeaders,
      method: HttpMethod.GET
    });
    expect(loginLogsAfterDeleteResponse.status).toEqual(HttpStatus.OK);
    expect((await loginLogsAfterDeleteResponse.json()).result.items).toEqual(
      otherUsersLoginLogs
    );
  });
  it('should leave the deleted login logs out of the own list and the login statistics of user 0, who deletes them with a numeric userId filter and can not read them with withDeleted', async () => {
    const { datetime } = user0LoginLogs[0];
    const remainingLoginLogs: TestUserLoginLog[] = [];
    for (const loginLog of user0LoginLogs) {
      if (loginLog.datetime !== datetime) {
        remainingLoginLogs.push(loginLog);
      }
    }
    expect(await findUserLoginLogs(user0AccessToken)).toEqual(
      remainingLoginLogs
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { userId: user0Id }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    expect(await response.json()).toEqual({
      result: { count: user0LoginLogs.length }
    });
    expect(await findUserLoginLogs(user0AccessToken)).toEqual([]);
    const withDeletedResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&withDeleted=true`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(withDeletedResponse.status).toEqual(HttpStatus.OK);
    expect((await withDeletedResponse.json()).result.items).toEqual([]);
    const statisticsResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs/statistics?filters[userId]=${user0Id}`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(statisticsResponse.status).toEqual(HttpStatus.OK);
    const statistics: TestUserLoginStatistics = await statisticsResponse.json();
    expect(statistics.loginCount).toEqual(0);
  });
  it('should return none of the deleted login logs of user 0 as the original items of a delete that user 0 sends with withDeleted', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?withDeleted=true`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { userId: user0Id },
          returnOriginalItems: true
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    expect(await response.json()).toEqual({
      result: { count: 0, originalItems: [] }
    });
  });
  it('should keep the own login logs of user 0 for the administrators when user 0 asks for a hard delete', async () => {
    const deleteResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { userId: user0Id },
          softDelete: false
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    expect(await deleteResponse.json()).toEqual({
      result: { count: user0LoginLogs.length }
    });
    const softDeletedLoginLogs: TestUserLoginLog[] = [];
    for (const loginLog of user0LoginLogs) {
      softDeletedLoginLogs.push({ ...loginLog, deletedAt: expect.any(String) });
    }
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&withDeleted=true&orderBy[datetime]=asc&orderBy[requestId]=asc&` +
        `filters[userId]=${user0Id}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(adminResponse.status).toEqual(HttpStatus.OK);
    expect((await adminResponse.json()).result.items).toEqual(
      softDeletedLoginLogs
    );
  });
  it('should throw a forbidden error when user 0 tries to delete the login logs of another user', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { userId: adminUserId }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result');
  });
  it('should find courses as user 0 (no options) - only the assigned courses are returned', async () => {
    // without a courseTypeId filter, the free courses authorization point doesn't apply, so the non-free courses one
    // adds the ids of the courses assigned to user 0 (courses 1 and 4 in the seed) to the filters
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[id][]=1&filters[id][]=4`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toEqual(adminResponseBody.result);
  });
  it('should find free courses as user 0 (pagination, page 1)', async () => {
    // the courseTypeId filter for free courses is the required static data of the free courses authorization point
    const query = 'filters[courseTypeId]=1&page=1&perPage=1';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?${query}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?${query}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(1);
    // the free courses authorization point removes the deletedAt field from the output - it's null for the found courses
    const adminItems: TestCourse[] = adminResponseBody.result.items;
    const expectedItems: TestCourse[] = [];
    for (const i in adminItems) {
      const { deletedAt: _deletedAt, ...item } = adminItems[i];
      expectedItems.push(item);
    }
    expect(responseBody.result).toEqual({
      ...adminResponseBody.result,
      items: expectedItems
    });
  });
  it('should find free courses as user 0 (pagination, page 2)', async () => {
    const query = 'filters[courseTypeId]=1&page=2&perPage=1';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?${query}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?${query}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(2);
    expect(responseBody.result.perPage).toEqual(1);
    // the free courses authorization point removes the deletedAt field from the output - it's null for the found courses
    const adminItems: TestCourse[] = adminResponseBody.result.items;
    const expectedItems: TestCourse[] = [];
    for (const i in adminItems) {
      const { deletedAt: _deletedAt, ...item } = adminItems[i];
      expectedItems.push(item);
    }
    expect(responseBody.result).toEqual({
      ...adminResponseBody.result,
      items: expectedItems
    });
  });
  it('should find free courses as user 0 (sorting)', async () => {
    const query = 'filters[courseTypeId]=1&orderBy[id]=desc';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?${query}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?${query}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    // the free courses authorization point removes the deletedAt field from the output - it's null for the found courses
    const adminItems: TestCourse[] = adminResponseBody.result.items;
    const expectedItems: TestCourse[] = [];
    for (const i in adminItems) {
      const { deletedAt: _deletedAt, ...item } = adminItems[i];
      expectedItems.push(item);
    }
    expect(responseBody.result).toEqual({
      ...adminResponseBody.result,
      items: expectedItems
    });
    const items: TestCourse[] = responseBody.result.items;
    for (let i = 1; i < items.length; i++) {
      expect(items[i].id < items[i - 1].id).toEqual(true);
    }
  });
  it('should find all free courses as user 0 (no sorting and pagination)', async () => {
    const query = 'filters[courseTypeId]=1&findAll=true';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?${query}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?${query}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    // the free courses authorization point removes the deletedAt field from the output - it's null for the found courses
    const adminItems: TestCourse[] = adminResponseBody.result.items;
    const expectedItems: TestCourse[] = [];
    for (const i in adminItems) {
      const { deletedAt: _deletedAt, ...item } = adminItems[i];
      expectedItems.push(item);
    }
    expect(responseBody.result).toEqual({
      ...adminResponseBody.result,
      items: expectedItems
    });
    const items: TestCourse[] = responseBody.result.items;
    for (const i in items) {
      expect(items[i].courseTypeId).toEqual(1);
    }
  });
  it('should throw a forbidden error when user 0 tries to find a non-free course that is not assigned to them', async () => {
    // course 3 is not free (courseTypeId 2), so the free courses authorization point doesn't apply, and it's not
    // assigned to user 0, so the non-free courses authorization point denies access
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[id]=3`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result');
  });
  it('should throw a forbidden error when user 0 tries to find one non-free course that is not assigned to them', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/item/3`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result');
  });
  it('should throw a forbidden error when user 0 tries to access a controller that none of their authorization points cover', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result');
  });
  it('should throw a forbidden error when user 0 tries to call a handler that none of their authorization points cover', async () => {
    // the courses authorization points of user 0 only cover find and findOne
    const name = 'Test create course - forbidden for user 0';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        body: JSON.stringify({
          data: { courseTypeId: 1, name }
        }),
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.FORBIDDEN);
    const responseBody = await response.json();
    expect(responseBody).not.toHaveProperty('result');
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&filters[name]=${encodeURIComponent(name)}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(adminResponseBody.result.items).toHaveLength(0);
  });
  it("should find only the assigned courses as user 0 when the required static data for free courses doesn't match", async () => {
    // courseTypeId 2 fails the required static data of the free courses authorization point, so the next one (non-free
    // courses) applies and adds the ids of the courses assigned to user 0 (courses 1 and 4 in the seed) to the filters
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=2`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=2&filters[id][]=1&filters[id][]=4`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toEqual(adminResponseBody.result);
  });
  it('should find only the assigned courses as user 0 when the required static data is tested against boolean strings', async () => {
    // "true" and "false" are also tested as booleans, which don't match the courseTypeId 1 of the free courses
    // authorization point either, so the non-free courses authorization point applies
    const booleanStrings = ['true', 'false'];
    for (const i in booleanStrings) {
      const booleanString = booleanStrings[i];
      const response = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=${booleanString}`,
        {
          headers: {
            authorization: `Bearer ${user0AccessToken}`,
            'content-type': 'application/json'
          },
          method: HttpMethod.GET
        }
      );
      expect(response.status).toEqual(HttpStatus.OK);
      const responseBody = await response.json();
      const adminResponse = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=${booleanString}&filters[id][]=1&filters[id][]=4`,
        {
          headers: {
            authorization: `Bearer ${adminAccessToken}`,
            'content-type': 'application/json'
          },
          method: HttpMethod.GET
        }
      );
      const adminResponseBody = await adminResponse.json();
      expect(responseBody).toHaveProperty('result');
      expect(responseBody.result).toEqual(adminResponseBody.result);
    }
  });
  it('should find only the assigned courses as user 0, without the forbidden filter by the name of the course type', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?include[]=courseType&filters[courseType.name]=Free`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const responseWithoutFilter = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?include[]=courseType`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseWithoutFilterBody = await responseWithoutFilter.json();
    expect(responseBody.result).toEqual(responseWithoutFilterBody.result);
    // the assigned courses include course 4, which isn't free, so the filter would have changed the result
    const nonFreeCourses: TestCourse[] = [];
    const items: TestCourseWithCourseType[] = responseBody.result.items;
    for (const i in items) {
      const item = items[i];
      if (item.courseType.name !== 'Free') {
        nonFreeCourses.push(item);
      }
    }
    expect(nonFreeCourses.length).toBeGreaterThan(0);
  });
  it('should find only the assigned courses as user 0, without the forbidden negated filter by the name of the course type', async () => {
    const negatedFilterResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      user0AccessToken,
      '?include[]=courseType&filters[$not][courseType.name]=Free'
    );
    const unfilteredResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      user0AccessToken,
      '?include[]=courseType'
    );
    expect(negatedFilterResponse.status).toEqual(HttpStatus.OK);
    expect(unfilteredResponse.status).toEqual(HttpStatus.OK);
    expect(negatedFilterResponse.body.result).toEqual(
      unfilteredResponse.body.result
    );
  });
  it("should get the same response as the admin when user 0 filters by an object value that doesn't match the required static data", async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId][x]=1`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId][x]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(adminResponse.status);
    expect(await response.json()).toEqual(await adminResponse.json());
  });
  it('should throw a bad request error when user 0 sends the filters as an array of objects, the same as the admin', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[0][foo]=1`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[0][foo]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(await response.json()).toEqual(await adminResponse.json());
  });
  it('should throw a bad request error when user 0 sends the filters as an array of strings, the same as the admin', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[0]=x`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[0]=x`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(await response.json()).toEqual(await adminResponse.json());
  });
  it('should find only the assigned courses as user 0 when an array of course ids, including non-assigned ones, is provided', async () => {
    // the non-free courses authorization point narrows the array down to the courses assigned to user 0 - course 4,
    // since course 3 isn't assigned to user 0
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[id][]=4&filters[id][]=3`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[id][]=4`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toEqual(adminResponseBody.result);
  });
  it('should find one free course as user 0', async () => {
    // course 2 is free, so the findOne free course authorization point grants access with the courseTypeId filter
    const path = '/courses/item/2?filters[courseTypeId]=1';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}${path}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}${path}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toEqual(adminResponseBody.result);
  });
  it('should find no course as user 0 for an id that does not exist, without failing on the forbidden output data of its relations', async () => {
    // the findOne free course authorization point forbids result.courseType.createdAt, which runs through a null result here
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/item/999999?filters[courseTypeId]=1`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result).toBeNull();
  });
  it('should find free courses as user 0 with a non-allowed relation removed from the included relations', async () => {
    // the authorization points only allow lessons, lessons.lessonType and courseType in the included relations,
    // so category is removed from the input data before it reaches the controller
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=1&include[]=lessons&include[]=category`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=1&include[]=lessons`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    // the free courses authorization point removes the deletedAt field from the output - it's null for the found courses
    const adminItems: TestCourse[] = adminResponseBody.result.items;
    const expectedItems: TestCourse[] = [];
    for (const i in adminItems) {
      const { deletedAt: _deletedAt, ...item } = adminItems[i];
      expectedItems.push(item);
    }
    expect(responseBody.result).toEqual({
      ...adminResponseBody.result,
      items: expectedItems
    });
    const items: TestCourse[] = responseBody.result.items;
    for (const i in items) {
      expect(items[i]).toHaveProperty('lessons');
      expect(items[i]).not.toHaveProperty('category');
    }
  });
  it('should find free courses as user 0 with the included relations removed when none of them are allowed', async () => {
    // category is not in the allowed included relations, so the whole include is removed from the input data
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=1&include[]=category`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=1`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    // the free courses authorization point removes the deletedAt field from the output - it's null for the found courses
    const adminItems: TestCourse[] = adminResponseBody.result.items;
    const expectedItems: TestCourse[] = [];
    for (const i in adminItems) {
      const { deletedAt: _deletedAt, ...item } = adminItems[i];
      expectedItems.push(item);
    }
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toEqual({
      ...adminResponseBody.result,
      items: expectedItems
    });
    const items: TestCourse[] = responseBody.result.items;
    for (const i in items) {
      expect(items[i]).not.toHaveProperty('category');
    }
  });
  it('should find free courses as user 0 with the included relations matched against the allowed relation patterns', async () => {
    // lessons.lessonType matches the /lessons(\.lessonType)?/ pattern of the allowed included relations, while
    // lessons.courses doesn't, so it's removed from the input data
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=1&` +
        'include[]=lessons.lessonType&include[]=lessons.courses',
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=1&include[]=lessons.lessonType`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    // the free courses authorization point removes the deletedAt field from the output - it's null for the found courses
    const adminItems: TestCourse[] = adminResponseBody.result.items;
    const expectedItems: TestCourse[] = [];
    for (const i in adminItems) {
      const { deletedAt: _deletedAt, ...item } = adminItems[i];
      expectedItems.push(item);
    }
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toEqual({
      ...adminResponseBody.result,
      items: expectedItems
    });
    const items: (TestCourse & {
      lessons: { courses?: unknown; lessonType?: unknown }[];
    })[] = responseBody.result.items;
    for (const i in items) {
      const { lessons } = items[i];
      for (const j in lessons) {
        expect(lessons[j]).toHaveProperty('lessonType');
        expect(lessons[j]).not.toHaveProperty('courses');
      }
    }
  });
  it('should find one free course as user 0 with a forbidden field of an included relation removed from the output data', async () => {
    // the findOne free course authorization point forbids courseType.createdAt values that match /[0-9]/,
    // so the datetime is removed from the included courseType
    const path = '/courses/item/2?filters[courseTypeId]=1&include[]=courseType';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}${path}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}${path}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('courseType');
    expect(responseBody.result.courseType).not.toHaveProperty('createdAt');
    // the admin's output is not mutated
    expect(adminResponseBody.result.courseType).toHaveProperty('createdAt');
    const { createdAt: _createdAt, ...expectedCourseType } =
      adminResponseBody.result.courseType;
    expect(responseBody.result).toEqual({
      ...adminResponseBody.result,
      courseType: expectedCourseType
    });
  });
  it('should find free courses as user 0 with the output data mutated by the authorization point', async () => {
    // the free courses authorization point only allows createdAt and deletedAt values that match /[0-9-.:TZ]/ -
    // createdAt is a datetime, so it's kept, while deletedAt is null for the found courses, so it's removed
    const query = 'filters[courseTypeId]=1&findAll=true';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?${query}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?${query}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    const items: TestCourse[] = responseBody.result.items;
    const adminItems: TestCourse[] = adminResponseBody.result.items;
    expect(items.length).toBeGreaterThan(0);
    expect(items).toHaveLength(adminItems.length);
    for (const i in items) {
      expect(items[i]).toHaveProperty('createdAt');
      expect(items[i]).not.toHaveProperty('deletedAt');
    }
    // the admin's output is not mutated
    for (const i in adminItems) {
      expect(adminItems[i]).toHaveProperty('createdAt');
      expect(adminItems[i]).toHaveProperty('deletedAt');
      expect(adminItems[i].deletedAt).toBeNull();
    }
  });
  it('should find one non-free course assigned to user 0', async () => {
    // there's no courseTypeId filter, so the findOne free course authorization point doesn't apply, while the
    // findOne non-free course one grants access, since course 4 is one of the courses assigned to user 0
    const courseId = 4;
    const path = `/courses/item/${courseId}`;
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}${path}`,
      {
        headers: {
          authorization: `Bearer ${user0AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}${path}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.id).toEqual(courseId);
    expect(responseBody.result).toEqual(adminResponseBody.result);
  });
  // course 1, which is assigned to user 0, is soft deleted in the delete suite
  it('should not include the soft-deleted courses in the included assigned courses of a user', async () => {
    const coursesResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const courses: TestCourse[] = (await coursesResponse.json()).result.items;
    const existingCourseIds: Record<number, boolean> = {};
    for (const i in courses) {
      existingCourseIds[courses[i].id] = true;
    }
    expect(existingCourseIds[1]).toBeUndefined();
    const usersResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id]=${user0Id}&include[]=assignedCourses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(usersResponse.status).toEqual(HttpStatus.OK);
    const [user0]: TestUserWithAssignedCourses[] = (await usersResponse.json())
      .result.items;
    expect(user0.assignedCourses.length).toBeGreaterThan(0);
    const assignedCourses = user0.assignedCourses;
    for (const assignedCourse of assignedCourses) {
      expect(existingCourseIds[assignedCourse.id]).toEqual(true);
    }
  });
  it('should include the soft-deleted courses in the included assigned courses of a user only for the support role when withDeletedPerRelation is set', async () => {
    const supportAccessToken = await loginUser(
      'support@node-c.com',
      'SupportPassword1'
    );
    const url =
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id]=${user0Id}` +
      '&include[]=assignedCourses&withDeleted=true&withDeletedPerRelation[user.assignedCourses]=true';
    const adminResponse = await fetch(url, {
      headers: {
        authorization: `Bearer ${adminAccessToken}`,
        'content-type': 'application/json'
      },
      method: HttpMethod.GET
    });
    expect(adminResponse.status).toEqual(HttpStatus.OK);
    const [adminUser0]: TestUserWithAssignedCourses[] = (
      await adminResponse.json()
    ).result.items;
    let adminDeletedCourse: TestCourse | undefined;
    const adminAssignedCourses = adminUser0.assignedCourses;
    for (const assignedCourse of adminAssignedCourses) {
      if (assignedCourse.id === 1) {
        adminDeletedCourse = assignedCourse;
      }
    }
    expect(adminDeletedCourse).toBeUndefined();
    const supportResponse = await fetch(url, {
      headers: {
        authorization: `Bearer ${supportAccessToken}`,
        'content-type': 'application/json'
      },
      method: HttpMethod.GET
    });
    expect(supportResponse.status).toEqual(HttpStatus.OK);
    const [supportUser0]: TestUserWithAssignedCourses[] = (
      await supportResponse.json()
    ).result.items;
    let supportDeletedCourse: TestCourse | undefined;
    const supportAssignedCourses = supportUser0.assignedCourses;
    for (const assignedCourse of supportAssignedCourses) {
      if (assignedCourse.id === 1) {
        supportDeletedCourse = assignedCourse;
      }
    }
    expect(supportDeletedCourse).toBeDefined();
    expect(supportDeletedCourse?.deletedAt).not.toBeNull();
  });
  it('should find premium courses as user 1 with the forbidden included relations removed from the input data', async () => {
    const user1AccessToken = await loginUser('user1@node-c.com', 'User1Password');
    // courseTypeId 3 fails the free courses permission and course 4 isn't assigned to user 1, so the non-free courses
    // one fails too - the premium courses permission applies, and since category matches its forbidden input data,
    // the whole include field is removed (courseType included)
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=3&filters[id]=4&` +
        'include[]=courseType&include[]=category',
      {
        headers: {
          authorization: `Bearer ${user1AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[courseTypeId]=3&filters[id]=4`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toEqual(adminResponseBody.result);
    const items: TestCourse[] = responseBody.result.items;
    for (const i in items) {
      expect(items[i]).not.toHaveProperty('category');
      expect(items[i]).not.toHaveProperty('courseType');
    }
  });
  it('should find course tags as user 2 with deduplicated assigned course type values', async () => {
    const user2AccessToken = await loginUser('user2@node-c.com', 'User2Password');
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseTags?include[]=courses`,
      {
        headers: {
          authorization: `Bearer ${user2AccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const adminResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseTags?include[]=courses&filters[courses.courseTypeId]=1`,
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
    const adminResponseBody = await adminResponse.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toEqual(adminResponseBody.result);
  });
});
