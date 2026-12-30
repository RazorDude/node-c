/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { type Cluster, Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DataCacheHashmapUserTournamentsProgressStatus } from '../../src/data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.definitions.js';

import {
  TestCourse,
  TestCourseListResponseBody,
  TestCoursePageResponseBody,
  TestCourseRating,
  TestRedisTopology,
  TestUserLoginLog,
  TestUserTournamentProgress
} from './common/e2e.common.definitions.js';
import {
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  REDIS_SENTINEL_MASTER_NAME,
  REDIS_TOPOLOGY_MODULE_CASES,
  USER_TOURNAMENTS_PROGRESS_TTL_IN_SECONDS,
  connectToCacheHashmap,
  connectToRedisCluster,
  connectToRedisSentinel,
  deleteStoredUserTournamentsProgress,
  findAllCourseIds,
  findCourse,
  findCourseAuditLogs,
  findTournamentId,
  findUserByEmail,
  findUserLoginLogs,
  getRedisNodeList,
  getStoredUserTournamentsProgress,
  getUserTournamentsProgressTTL,
  loginUser,
  readEndToEndTestsEnv,
  requestCourses,
  requestCoursesWithBody,
  requestUserTournamentsProgress,
  setStoredUserTournamentsProgress
} from './common/e2e.common.js';

describe('NodeC.Apps.Test.CoursePlatformDelegated - admin - delete', () => {
  const nonArrayUserId = 999927;
  const userId = 999921;
  let adminAccessToken = '';
  let adminLoginLogs: TestUserLoginLog[] = [];
  let client: Redis;
  let clusterClient: Cluster;
  let deletedCourseId = 0;
  let sentinelClient: Redis;
  let supportAccessToken = '';
  beforeAll(async () => {
    adminAccessToken = await loginUser('admin@node-c.com', 'AdminPassword');
    supportAccessToken = await loginUser(
      'support@node-c.com',
      'SupportPassword1'
    );
    adminLoginLogs = await findUserLoginLogs(adminAccessToken);
    client = await connectToCacheHashmap();
    clusterClient = await connectToRedisCluster();
    sentinelClient = await connectToRedisSentinel();
  });
  afterAll(async () => {
    await deleteStoredUserTournamentsProgress(client, [nonArrayUserId, userId]);
    client.disconnect();
    clusterClient.disconnect();
    sentinelClient.disconnect();
  });
  it('should find the progress of a user in the nested container', async () => {
    const chessOpenTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Open'
    );
    const goMastersTournamentId = await findTournamentId(
      adminAccessToken,
      'Go Masters'
    );
    const { body, status } = await requestUserTournamentsProgress<{
      result: { items: TestUserTournamentProgress[] };
    }>(adminAccessToken, {
      method: HttpMethod.GET,
      path: `?findAll=true&filters[userId]=${userId}`
    });
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result.items).toEqual([
      {
        progress: 100,
        status: DataCacheHashmapUserTournamentsProgressStatus.Completed,
        tournamentId: chessOpenTournamentId,
        userId
      },
      {
        progress: 40,
        status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
        tournamentId: goMastersTournamentId,
        userId
      }
    ]);
  });
  it('should let a user leave a tournament, keeping the other tournaments of the user and the TTL', async () => {
    const chessOpenTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Open'
    );
    const goMastersTournamentId = await findTournamentId(
      adminAccessToken,
      'Go Masters'
    );
    const { body, status } = await requestUserTournamentsProgress<{
      result: { count: number };
    }>(adminAccessToken, {
      body: { filters: { tournamentId: chessOpenTournamentId, userId } },
      method: HttpMethod.DELETE,
      path: ''
    });
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result.count).toEqual(1);
    expect(await getStoredUserTournamentsProgress(client, userId)).toEqual({
      tournaments: {
        data: [
          {
            progress: 40,
            status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
            tournamentId: goMastersTournamentId,
            userId
          }
        ]
      }
    });
    expect(await getUserTournamentsProgressTTL(client, userId)).toBeGreaterThan(
      USER_TOURNAMENTS_PROGRESS_TTL_IN_SECONDS - 100
    );
  });
  it('should delete no courses in the cache and no tournament progress of a user when a primary key filter is an empty list', async () => {
    const cacheCourseIdsBefore = await findAllCourseIds(
      adminAccessToken,
      'cache'
    );
    const progressBefore = await getStoredUserTournamentsProgress(
      client,
      userId
    );
    const { body: coursesBody, status: coursesStatus } =
      await requestCoursesWithBody<{ result: { count: number } }>(
        BASE_URL_COURSE_PLATFORM_DELEGATED,
        adminAccessToken,
        {
          body: { dataServices: ['cache'], filters: { id: [] } },
          method: HttpMethod.DELETE,
          path: ''
        }
      );
    expect(coursesStatus).toEqual(HttpStatus.OK);
    expect(coursesBody.result.count).toEqual(0);
    const { body: progressBody, status: progressStatus } =
      await requestUserTournamentsProgress<{ result: { count: number } }>(
        adminAccessToken,
        {
          body: { filters: { tournamentId: [], userId } },
          method: HttpMethod.DELETE,
          path: ''
        }
      );
    expect(progressStatus).toEqual(HttpStatus.OK);
    expect(progressBody.result.count).toEqual(0);
    expect(await findAllCourseIds(adminAccessToken, 'cache')).toEqual(
      cacheCourseIdsBefore
    );
    expect(await getStoredUserTournamentsProgress(client, userId)).toEqual(
      progressBefore
    );
  });
  it('should throw a not found error when trying to delete users, since the delete route is not enabled in the users controller', async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?findAll=true`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { id: dataPreDeleteBody.result.items[0].id }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.NOT_FOUND);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('Not found');
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(HttpStatus.NOT_FOUND);
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?findAll=true`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    expect(dataPostDeleteBody.result.items).toEqual(
      dataPreDeleteBody.result.items
    );
  });
  it('should throw a bad request error and delete no login logs when the filters of an administrator hold an empty date range', async () => {
    const deleteResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { datetime: {} }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(deleteResponse.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(await deleteResponse.json()).not.toHaveProperty('result');
    expect(await findUserLoginLogs(adminAccessToken)).toEqual(adminLoginLogs);
  });
  it('should keep the deleted login logs of a user for the administrators', async () => {
    const { datetime, userId: loginLogUserId } = adminLoginLogs[0];
    const deletedLoginLogs: TestUserLoginLog[] = [];
    const keptLoginLogs: TestUserLoginLog[] = [];
    for (const loginLog of adminLoginLogs) {
      if (
        loginLog.datetime === datetime &&
        loginLog.userId === loginLogUserId
      ) {
        deletedLoginLogs.push({ ...loginLog, deletedAt: expect.any(String) });
        continue;
      }
      keptLoginLogs.push(loginLog);
    }
    const deleteResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { datetime, userId: loginLogUserId }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    expect(await deleteResponse.json()).toEqual({
      result: { count: deletedLoginLogs.length }
    });
    expect(await findUserLoginLogs(adminAccessToken)).toEqual(keptLoginLogs);
    const withDeletedResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&withDeleted=true&orderBy[requestId]=asc&` +
        `filters[datetime]=${encodeURIComponent(datetime)}&filters[userId]=${loginLogUserId}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(withDeletedResponse.status).toEqual(HttpStatus.OK);
    expect((await withDeletedResponse.json()).result.items).toEqual(
      deletedLoginLogs
    );
  });
  it('should erase the login logs of a user for good, also the ones that an administrator deleted before, when an administrator deletes them with softDelete set to false', async () => {
    const supportUserId = (
      await findUserByEmail(adminAccessToken, 'support@node-c.com')
    ).id;
    const loginLogsBeforeDelete = await findUserLoginLogs(adminAccessToken);
    const keptLoginLogs: TestUserLoginLog[] = [];
    const supportLoginLogs: TestUserLoginLog[] = [];
    for (const loginLog of loginLogsBeforeDelete) {
      if (Number(loginLog.userId) === supportUserId) {
        supportLoginLogs.push(loginLog);
        continue;
      }
      keptLoginLogs.push(loginLog);
    }
    expect(supportLoginLogs.length).toBeGreaterThan(0);
    const { datetime, userId: supportLoginLogUserId } = supportLoginLogs[0];
    const softDeletedLoginLogs: TestUserLoginLog[] = [];
    for (const loginLog of supportLoginLogs) {
      if (loginLog.datetime === datetime) {
        softDeletedLoginLogs.push(loginLog);
      }
    }
    const softDeleteResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { datetime, userId: supportLoginLogUserId },
          returnOriginalItems: true
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(softDeleteResponse.status).toEqual(HttpStatus.OK);
    const softDeleteResponseBody = await softDeleteResponse.json();
    expect(softDeleteResponseBody.result.count).toEqual(
      softDeletedLoginLogs.length
    );
    expect(softDeleteResponseBody.result.originalItems).toHaveLength(
      softDeletedLoginLogs.length
    );
    expect(softDeleteResponseBody.result.originalItems).toEqual(
      expect.arrayContaining(softDeletedLoginLogs)
    );
    const deleteResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { userId: supportUserId },
          softDelete: false
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    expect(await deleteResponse.json()).toEqual({
      result: { count: supportLoginLogs.length }
    });
    expect(await findUserLoginLogs(adminAccessToken)).toEqual(keptLoginLogs);
    const withDeletedResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&withDeleted=true&filters[userId]=${supportUserId}`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(withDeletedResponse.status).toEqual(HttpStatus.OK);
    expect((await withDeletedResponse.json()).result.items).toEqual([]);
  });
  it('should delete courses in the DB - filter by id', async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const preItems: TestCourse[] = dataPreDeleteBody.result.items;
    const courseToDelete = preItems[0];
    deletedCourseId = courseToDelete.id;
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { id: courseToDelete.id }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.originalItems).toBeUndefined();
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    // the deleted course was the first one, so the rest should remain the same
    expect(dataPostDeleteBody.result.items).toEqual(preItems.slice(1));
    const auditLogs = await findCourseAuditLogs(
      adminAccessToken,
      String(courseToDelete.id),
      'delete'
    );
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].dataBefore).toEqual({
      count: 1,
      items: [
        expect.objectContaining({
          id: courseToDelete.id,
          name: courseToDelete.name
        })
      ]
    });
  });
  it('should return a count of 0 when an administrator deletes a course that another administrator has just deleted, and record the empty delete in the audit log', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { id: deletedCourseId },
          returnOriginalItems: true
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    expect((await response.json()).result).toEqual({
      count: 0,
      originalItems: []
    });
    const auditLogs = await findCourseAuditLogs(
      adminAccessToken,
      String(deletedCourseId),
      'delete'
    );
    expect(auditLogs).toHaveLength(2);
    expect(auditLogs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ dataBefore: { count: 0, items: [] } })
      ])
    );
  });
  it('should find a deleted course only for the support user, whose permission is the only one that allows withDeleted', async () => {
    const courseIds = await findAllCourseIds(adminAccessToken, 'main');
    const courseIdToDelete = courseIds[courseIds.length - 1];
    const deleteResponse = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: { filters: { id: courseIdToDelete } },
        method: HttpMethod.DELETE,
        path: ''
      }
    );
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    expect(deleteResponse.body.result).toEqual({ count: 1 });
    const supportResponse = await requestCourses<TestCourseListResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      supportAccessToken,
      `?findAll=true&withDeleted=true&filters[id]=${courseIdToDelete}`
    );
    expect(supportResponse.status).toEqual(HttpStatus.OK);
    expect(supportResponse.body.result.items).toEqual([
      expect.objectContaining({
        deletedAt: expect.any(String),
        id: courseIdToDelete
      })
    ]);
    const adminResponse = await requestCourses<TestCourseListResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      `?findAll=true&withDeleted=true&filters[id]=${courseIdToDelete}`
    );
    expect(adminResponse.status).toEqual(HttpStatus.OK);
    expect(adminResponse.body.result.items).toEqual([]);
    expect(await findAllCourseIds(adminAccessToken, 'main')).not.toContain(
      courseIdToDelete
    );
  });
  it('should count the deleted courses in the total of a page when the request sets withDeleted', async () => {
    const adminCourseIds = await findAllCourseIds(adminAccessToken, 'main');
    const supportCoursesResponse =
      await requestCourses<TestCourseListResponseBody>(
        BASE_URL_COURSE_PLATFORM_DELEGATED,
        supportAccessToken,
        '?findAll=true&withDeleted=true'
      );
    expect(supportCoursesResponse.status).toEqual(HttpStatus.OK);
    const supportCoursesCount = supportCoursesResponse.body.result.items.length;
    expect(supportCoursesCount).toBeGreaterThan(adminCourseIds.length);
    const pageResponse = await requestCourses<TestCoursePageResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      supportAccessToken,
      '?page=1&perPage=1&withDeleted=true'
    );
    expect(pageResponse.status).toEqual(HttpStatus.OK);
    expect(pageResponse.body.result).toEqual(
      expect.objectContaining({
        more: true,
        page: 1,
        perPage: 1,
        totalCount: supportCoursesCount
      })
    );
    expect(pageResponse.body.result.items).toHaveLength(1);
  });
  it('should return only the deleted courses when the support user lists the courses that were deleted since a given moment', async () => {
    const allCoursesResponse = await requestCourses<TestCourseListResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      supportAccessToken,
      '?findAll=true&withDeleted=true&orderBy[id]=desc'
    );
    let from = '';
    for (const course of allCoursesResponse.body.result.items) {
      if (course.id === deletedCourseId) {
        from = course.deletedAt || '';
      }
    }
    const fromTime = new Date(from).getTime();
    const expectedDeletedSinceIds: number[] = [];
    for (const course of allCoursesResponse.body.result.items) {
      if (
        course.deletedAt &&
        new Date(course.deletedAt).getTime() >= fromTime
      ) {
        expectedDeletedSinceIds.push(course.id);
      }
    }
    const deletedSinceResponse =
      await requestCourses<TestCourseListResponseBody>(
        BASE_URL_COURSE_PLATFORM_DELEGATED,
        supportAccessToken,
        `?findAll=true&withDeleted=true&orderBy[id]=desc&filters[deletedAt][$gte]=${encodeURIComponent(from)}`
      );
    const deletedSinceIds: number[] = [];
    for (const course of deletedSinceResponse.body.result.items) {
      deletedSinceIds.push(course.id);
    }
    expect(deletedSinceResponse.status).toEqual(HttpStatus.OK);
    expect(deletedSinceIds).toContain(deletedCourseId);
    expect(deletedSinceIds.length).toBeGreaterThan(1);
    expect(deletedSinceIds).toEqual(expectedDeletedSinceIds);
  });
  it('should throw an error when trying to delete courses in the DB without filters', async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: {}
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('filters must be a non-empty object');
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    expect(dataPostDeleteBody.result.items).toEqual(
      dataPreDeleteBody.result.items
    );
  });
  it('should delete courses in the DB - filter by id + other fields (all filtering options from find)', async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const preItems: TestCourse[] = dataPreDeleteBody.result.items;
    const firstCourse = preItems[0];
    const firstCourseTypeId = firstCourse.courseTypeId;
    let secondCourseTypeId = firstCourseTypeId;
    for (const item of preItems) {
      if (item.courseTypeId !== firstCourseTypeId) {
        secondCourseTypeId = item.courseTypeId;
        break;
      }
    }
    expect(secondCourseTypeId).not.toEqual(firstCourseTypeId);
    const courseTypeIds = [firstCourseTypeId, secondCourseTypeId];
    const courseTypeIdsMap = new Map<number, boolean>([
      [firstCourseTypeId, true],
      [secondCourseTypeId, true]
    ]);
    const highId = preItems[0].id;
    const lowId = preItems[5].id;
    const expectedItems = new Map<number, TestCourse>();
    for (const i in preItems) {
      const item = preItems[i];
      if (
        item.id >= lowId &&
        item.id <= highId &&
        item.id !== firstCourse.id &&
        courseTypeIdsMap.has(item.courseTypeId) &&
        item.name.includes('Test')
      ) {
        expectedItems.set(item.id, item);
      }
    }
    expect(expectedItems.size).toBeGreaterThan(0);
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: {
            courseTypeId: courseTypeIds,
            id: {
              $and: [{ $gte: lowId }, { $lte: highId }],
              $not: [firstCourse.id]
            },
            name: { $like: '%Test%' }
          },
          returnOriginalItems: true
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(expectedItems.size);
    expect(responseBody.result).toHaveProperty('originalItems');
    expect(responseBody.result.originalItems).toHaveLength(expectedItems.size);
    const originalItems: TestCourse[] = responseBody.result.originalItems;
    for (const i in originalItems) {
      const item = originalItems[i];
      expect(item).toEqual(expectedItems.get(item.id));
    }
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    const expectedPostItems: TestCourse[] = [];
    for (const i in preItems) {
      const item = preItems[i];
      if (!expectedItems.has(item.id)) {
        expectedPostItems.push(item);
      }
    }
    expect(dataPostDeleteBody.result.items).toEqual(expectedPostItems);
  });
  it('should delete courses in the DB - filter by id + a field of a relation (shallow)', async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const preItems: TestCourse[] = dataPreDeleteBody.result.items;
    const courseTypeId = preItems[0].courseTypeId;
    const highId = preItems[0].id;
    const lowId = preItems[5].id;
    const expectedItems = new Map<number, TestCourse>();
    for (const i in preItems) {
      const item = preItems[i];
      if (
        item.id >= lowId &&
        item.id <= highId &&
        item.courseTypeId === courseTypeId
      ) {
        expectedItems.set(item.id, item);
      }
    }
    expect(expectedItems.size).toBeGreaterThan(0);
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: {
            'courseType.id': courseTypeId,
            id: { $gte: lowId, $lte: highId }
          },
          returnOriginalItems: true
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(expectedItems.size);
    expect(responseBody.result).toHaveProperty('originalItems');
    expect(responseBody.result.originalItems).toHaveLength(expectedItems.size);
    // the original items are found with the relation included, so only the relevant fields are compared
    const originalItems: (TestCourse & { courseType: { id: number } })[] =
      responseBody.result.originalItems;
    for (const i in originalItems) {
      const item = originalItems[i];
      expect(expectedItems.has(item.id)).toEqual(true);
      expect(item.courseType.id).toEqual(courseTypeId);
    }
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    const expectedPostItems: TestCourse[] = [];
    for (const i in preItems) {
      const item = preItems[i];
      if (!expectedItems.has(item.id)) {
        expectedPostItems.push(item);
      }
    }
    expect(dataPostDeleteBody.result.items).toEqual(expectedPostItems);
  });
  it('should delete courses in the DB - filter by id + a field of a relation (deep)', async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const preItems: TestCourse[] = dataPreDeleteBody.result.items;
    // find a course that has at least one lesson of the given lesson type
    const lessonTypeId = 1;
    const matchingCourses = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[lessons.lessonType.id]=${lessonTypeId}&` +
        'include[]=lessons&include[]=lessons.lessonType',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const matchingCoursesBody = await matchingCourses.json();
    expect(matchingCoursesBody.result.items.length).toBeGreaterThan(0);
    const courseToDelete: TestCourse = matchingCoursesBody.result.items[0];
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: {
            id: courseToDelete.id,
            'lessons.lessonType.id': lessonTypeId
          }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.originalItems).toBeUndefined();
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    const expectedPostItems: TestCourse[] = [];
    for (const i in preItems) {
      const item = preItems[i];
      if (item.id !== courseToDelete.id) {
        expectedPostItems.push(item);
      }
    }
    expect(dataPostDeleteBody.result.items).toEqual(expectedPostItems);
  });
  it('should not delete any courses in the DB due to inner join filters - filter by id + a field of a relation (deep)', async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const preItems: TestCourse[] = dataPreDeleteBody.result.items;
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: {
            id: preItems[0].id,
            'lessons.lessonType.id': 1758
          }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(0);
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    expect(dataPostDeleteBody.result.items).toEqual(preItems);
  });
  it('should delete courses in the cache - filter by id', async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const preItems: TestCourse[] = dataPreDeleteBody.result.items;
    expect(preItems.length).toBeGreaterThan(0);
    const courseToDelete = preItems[0];
    const preItemsById = new Map<number, TestCourse>();
    for (const i in preItems) {
      const item = preItems[i];
      preItemsById.set(item.id, item);
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          dataServices: ['cache'],
          filters: { id: courseToDelete.id }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.originalItems).toBeUndefined();
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    const postItems: TestCourse[] = dataPostDeleteBody.result.items;
    expect(postItems.length).toEqual(preItems.length - 1);
    for (const i in postItems) {
      const item = postItems[i];
      expect(item.id).not.toEqual(courseToDelete.id);
      expect(item).toEqual(preItemsById.get(item.id));
    }
  });
  it('should throw an error when trying to delete courses in the cache without an id filter', async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const preItems: TestCourse[] = dataPreDeleteBody.result.items;
    expect(preItems.length).toBeGreaterThan(0);
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          dataServices: ['cache'],
          filters: { name: preItems[0].name }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[RedisEntityRepositoryServicecourse][Find Error]: The primary key field id is required when requirePrimaryKeys is set to true.'
    );
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    expect(dataPostDeleteBody.result.items).toEqual(
      dataPreDeleteBody.result.items
    );
  });
  it('should delete courses in the cache - filter by id + simple field', async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const preItems: TestCourse[] = dataPreDeleteBody.result.items;
    expect(preItems.length).toBeGreaterThan(1);
    const candidateItems = [preItems[0], preItems[1]];
    const { courseTypeId } = preItems[0];
    const candidateIds: number[] = [];
    const expectedDeletedItems = new Map<number, TestCourse>();
    for (const i in candidateItems) {
      const item = candidateItems[i];
      candidateIds.push(item.id);
      if (item.courseTypeId === courseTypeId) {
        expectedDeletedItems.set(item.id, item);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          dataServices: ['cache'],
          filters: { courseTypeId, id: candidateIds },
          returnOriginalItems: true
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(expectedDeletedItems.size);
    expect(responseBody.result).toHaveProperty('originalItems');
    const originalItems: TestCourse[] = responseBody.result.originalItems;
    expect(originalItems).toHaveLength(expectedDeletedItems.size);
    for (const i in originalItems) {
      const item = originalItems[i];
      expect(item).toEqual(expectedDeletedItems.get(item.id));
    }
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    const postItems: TestCourse[] = dataPostDeleteBody.result.items;
    expect(postItems.length).toEqual(
      preItems.length - expectedDeletedItems.size
    );
    for (const i in postItems) {
      expect(expectedDeletedItems.has(postItems[i].id)).toEqual(false);
    }
  });
  it('should not delete any courses in the DB if no items are found - and return empty original data if specified', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { id: 999999 },
          returnOriginalItems: true
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result).toEqual({ count: 0, originalItems: [] });
  });
  it('should delete no courses in the DB when a filter is an empty list - a list of ids, a list of relation ids, a list under $not and an empty $or', async () => {
    const courseIdsBefore = await findAllCourseIds(adminAccessToken, 'main');
    const emptyListFilters = [
      { id: [] },
      { 'courseType.id': [] },
      { name: { $not: [] } },
      { $or: [] }
    ];
    for (const filters of emptyListFilters) {
      const { body, status } = await requestCoursesWithBody<{
        result: { count: number };
      }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
        body: { filters },
        method: HttpMethod.DELETE,
        path: ''
      });
      expect(status).toEqual(HttpStatus.OK);
      expect(body.result).toEqual({ count: 0 });
    }
    const { body: originalItemsBody, status: originalItemsStatus } =
      await requestCoursesWithBody<{
        result: { count: number; originalItems: TestCourse[] };
      }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
        body: { filters: { id: [] }, returnOriginalItems: true },
        method: HttpMethod.DELETE,
        path: ''
      });
    expect(originalItemsStatus).toEqual(HttpStatus.OK);
    expect(originalItemsBody.result).toEqual({ count: 0, originalItems: [] });
    expect(await findAllCourseIds(adminAccessToken, 'main')).toEqual(
      courseIdsBefore
    );
  });
  it('should throw an error when trying to delete courses in the hashmap cache with filters that are not columns of the course', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          dataServices: ['cacheHashmap'],
          filters: { notAColumn: 1 }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      'At least one filter field for deleting data is required.'
    );
  });
  it('should delete the courses created in the hashmap cache with a generated id, a string id and a course type', async () => {
    const courseIds = [1, 50, 5];
    for (const courseId of courseIds) {
      const response = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
        {
          headers: {
            authorization: `Bearer ${adminAccessToken}`,
            'content-type': 'application/json'
          },
          body: JSON.stringify({
            dataServices: ['cacheHashmap'],
            filters: { id: courseId }
          }),
          method: HttpMethod.DELETE.toUpperCase()
        }
      );
      expect(response.status).toEqual(HttpStatus.OK);
      expect((await response.json()).result.count).toEqual(1);
    }
  });
  it('should delete a course in the hashmap cache - filter by id', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          dataServices: ['cacheHashmap'],
          filters: { id: 4 }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?dataServices[]=cacheHashmap&findAll=true&individualSearch=false`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    expect(dataPostDeleteBody.result.items).toEqual([]);
  });
  it('should write an audit log entry for each course delete request, with the deleted courses, their count and the filters', async () => {
    const auditLogs = await findCourseAuditLogs(
      adminAccessToken,
      '999999',
      'delete'
    );
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].dataBefore).toEqual({ count: 0, items: [] });
    expect(auditLogs[0].entityPrimaryKeysAdditionalData).toEqual({
      filters: { id: 999999 }
    });
  });
  it("should delete courses in the DB - with options overrides for a data service that isn't used", async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const preItems: TestCourse[] = dataPreDeleteBody.result.items;
    const courseToDelete = preItems[0];
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { id: courseToDelete.id },
          optionsOverridesByService: {
            cache: {
              returnOriginalItems: true,
              runOnNoFirstServiceResultOnly: false
            }
          }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.originalItems).toBeUndefined();
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    expect(dataPostDeleteBody.result.items).toEqual(preItems.slice(1));
  });
  it("should return an error with status 500 when the DB returns an error that isn't handled - a JSON operator on a text column", async () => {
    const dataPreDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreDeleteBody = await dataPreDelete.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { name: { $contains: 'Cooking' } }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.INTERNAL_SERVER_ERROR);
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    expect(dataPostDeleteBody.result.items).toEqual(
      dataPreDeleteBody.result.items
    );
  });
  it('should delete a course in the DB and the cache, and return the original items only for the services that ask for them', async () => {
    const headers = {
      authorization: `Bearer ${adminAccessToken}`,
      'content-type': 'application/json'
    };
    const createResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        body: JSON.stringify({
          data: { courseTypeId: 2, name: 'Test multi-service delete course' }
        }),
        headers,
        method: HttpMethod.POST
      }
    );
    expect(createResponse.status).toEqual(HttpStatus.CREATED);
    const { result: createdCourse } = await createResponse.json();
    const createInCacheResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        body: JSON.stringify({
          data: {
            courseTypeId: createdCourse.courseTypeId,
            id: createdCourse.id,
            name: createdCourse.name
          },
          dataServices: ['cache']
        }),
        headers,
        method: HttpMethod.POST
      }
    );
    expect(createInCacheResponse.status).toEqual(HttpStatus.CREATED);
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        body: JSON.stringify({
          dataServices: ['main', 'cache'],
          filters: { id: createdCourse.id },
          optionsOverridesByService: { cache: { returnOriginalItems: false } },
          returnOriginalItems: true
        }),
        headers,
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.originalItems[0].id).toEqual(createdCourse.id);
    expect(responseBody.resultsByService.cache.count).toEqual(1);
    expect(responseBody.resultsByService.cache).not.toHaveProperty(
      'originalItems'
    );
  });
  it('should return the original items of every service when deleting a course without overrides per service', async () => {
    const { body: createBody, status: createStatus } =
      await requestCoursesWithBody<{ result: TestCourse }>(
        BASE_URL_COURSE_PLATFORM_DELEGATED,
        adminAccessToken,
        {
          body: {
            data: { courseTypeId: 2, name: 'Test original items course' }
          },
          method: HttpMethod.POST,
          path: ''
        }
      );
    expect(createStatus).toEqual(HttpStatus.CREATED);
    const { courseTypeId, id, name } = createBody.result;
    const { status: createInCacheStatus } = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: { data: { courseTypeId, id, name }, dataServices: ['cache'] },
        method: HttpMethod.POST,
        path: ''
      }
    );
    expect(createInCacheStatus).toEqual(HttpStatus.CREATED);
    const { body, status } = await requestCoursesWithBody<{
      result: { originalItems: TestCourse[] };
      resultsByService: { cache: { originalItems: TestCourse[] } };
    }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
      body: {
        dataServices: ['main', 'cache'],
        filters: { id },
        returnOriginalItems: true
      },
      method: HttpMethod.DELETE,
      path: ''
    });
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result.originalItems[0].id).toEqual(id);
    expect(body.resultsByService.cache.originalItems[0].id).toEqual(id);
  });
  it('should throw an error when a user leaves a tournament and the stored value has no array at the nested object container path', async () => {
    // a value that no route writes, such as one that another app version could leave behind
    const storedValue = {
      tournaments: { data: { tournamentId: 1, userId: nonArrayUserId } }
    };
    await setStoredUserTournamentsProgress(client, nonArrayUserId, storedValue);
    const { body, status } = await requestUserTournamentsProgress<{
      error: string;
    }>(adminAccessToken, {
      body: { filters: { tournamentId: 1, userId: nonArrayUserId } },
      method: HttpMethod.DELETE,
      path: ''
    });
    expect(status).toEqual(HttpStatus.BAD_REQUEST);
    expect(body.error).toEqual(
      "[RedisEntityRepositoryServiceuserTournamentsProgress][Delete Error]: The value at tournaments.data isn't an array."
    );
    expect(
      await getStoredUserTournamentsProgress(client, nonArrayUserId)
    ).toEqual(storedValue);
  });
  it('should reject a delete through the replica', async () => {
    const primaryIdsBefore = await findAllCourseIds(
      adminAccessToken,
      'cacheSentinel'
    );
    const { status } = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          dataServices: ['cacheSentinelReplica'],
          filters: { id: 1005 }
        },
        method: HttpMethod.DELETE,
        path: ''
      }
    );
    expect(status).toBeGreaterThanOrEqual(HttpStatus.BAD_REQUEST);
    expect(await findAllCourseIds(adminAccessToken, 'cacheSentinel')).toEqual(
      primaryIdsBefore
    );
  });
  it('should delete one course, then several courses in one call, in the Redis cluster and sentinel modules', async () => {
    const deleteRequests = [{ id: 1001 }, { id: [1002, 1003, 1004] }];
    const expectedCounts = [1, 3];
    for (const moduleCase of REDIS_TOPOLOGY_MODULE_CASES) {
      const { dataServiceName, storeKeyPrefix, topology, useHashmap } =
        moduleCase;
      const idsBefore = await findAllCourseIds(
        adminAccessToken,
        dataServiceName
      );
      for (let i = 0; i < deleteRequests.length; i++) {
        const { body, status } = await requestCoursesWithBody<{
          result: { count: number };
        }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
          body: {
            dataServices: [dataServiceName],
            filters: deleteRequests[i]
          },
          method: HttpMethod.DELETE,
          path: ''
        });
        expect(status).toEqual(HttpStatus.OK);
        expect(body.result.count).toEqual(expectedCounts[i]);
      }
      expect(await findAllCourseIds(adminAccessToken, dataServiceName)).toEqual(
        idsBefore.slice(4)
      );
      const rawClient =
        topology === TestRedisTopology.Cluster ? clusterClient : sentinelClient;
      const courseIds = [1001, 1002, 1003, 1004];
      for (const id of courseIds) {
        const exists = useHashmap
          ? await rawClient.hexists(storeKeyPrefix, `course-${id}`)
          : await rawClient.exists(`${storeKeyPrefix}-course-${id}`);
        expect(exists).toEqual(0);
      }
    }
  });
  it('should keep reading and writing after a failover', async () => {
    const envVars = await readEndToEndTestsEnv();
    const [firstSentinel] = getRedisNodeList(
      envVars.DATA_CACHE_SENTINEL_HOST,
      envVars.DATA_CACHE_SENTINEL_PORT
    );
    const sentinelOptions = {
      ...firstSentinel,
      password: envVars.DATA_CACHE_SENTINEL_PASSWORD
    };
    const sentinelCommandClient = new Redis(sentinelOptions);
    const sentinelSubscriber = new Redis(sentinelOptions);
    const switchMasterPromise = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('No +switch-master event within 30 seconds.'));
      }, 30_000);
      sentinelSubscriber.on('message', () => {
        clearTimeout(timeout);
        resolve();
      });
    });
    await sentinelSubscriber.subscribe('+switch-master');
    await sentinelCommandClient.call(
      'SENTINEL',
      'FAILOVER',
      REDIS_SENTINEL_MASTER_NAME
    );
    await switchMasterPromise;
    sentinelCommandClient.disconnect();
    sentinelSubscriber.disconnect();
    const dataServiceNames = ['cacheSentinel', 'cacheSentinelHashmap'];
    // the polled request in the loop may only use constants
    const accessToken = adminAccessToken;
    for (const dataServiceName of dataServiceNames) {
      // the clients reconnect to the new primary once the old one drops their connections
      await expect
        .poll(
          async () =>
            (
              await requestCoursesWithBody(
                BASE_URL_COURSE_PLATFORM_DELEGATED,
                accessToken,
                {
                  body: {
                    data: {
                      courseTypeId: 1,
                      id: 1600,
                      name: 'Failover course'
                    },
                    dataServices: [dataServiceName]
                  },
                  method: HttpMethod.POST,
                  path: ''
                }
              )
            ).status,
          { interval: 1000, timeout: 20_000 }
        )
        .toEqual(HttpStatus.CREATED);
      expect(
        await findCourse(adminAccessToken, dataServiceName, 1600)
      ).toMatchObject({ name: 'Failover course' });
    }
  }, 60_000);
  it('should soft delete a tournament in the Postgres DB, so that it is no longer found and its name can be used again', async () => {
    const chessBlitzTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Blitz'
    );
    const chessOpenTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Open'
    );
    const headers = {
      authorization: `Bearer ${adminAccessToken}`,
      'content-type': 'application/json'
    };
    const deleteResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments`,
      {
        body: JSON.stringify({ filters: { id: chessBlitzTournamentId } }),
        headers,
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    const deleteBody = await deleteResponse.json();
    expect(deleteBody.result.count).toEqual(1);
    const findResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments?findAll=true&` +
        `filters[id][]=${chessBlitzTournamentId}&filters[id][]=${chessOpenTournamentId}`,
      { headers }
    );
    expect(findResponse.status).toEqual(HttpStatus.OK);
    const findBody = await findResponse.json();
    expect(findBody.result.items).toEqual([
      expect.objectContaining({ id: chessOpenTournamentId })
    ]);
    const createResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments`,
      {
        body: JSON.stringify({
          data: {
            categories: ['chess'],
            name: 'chess blitz',
            rules: { rounds: 9, win: 1 },
            startsAt: '2027-06-01T10:00:00.000Z'
          }
        }),
        headers,
        method: HttpMethod.POST
      }
    );
    expect(createResponse.status).toEqual(HttpStatus.CREATED);
    const createBody = await createResponse.json();
    expect(createBody.result.id).not.toEqual(chessBlitzTournamentId);
  });
  it('should delete no tournaments in the Postgres DB when the id filter is an empty list', async () => {
    const headers = {
      authorization: `Bearer ${adminAccessToken}`,
      'content-type': 'application/json'
    };
    const findUrl = `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments?findAll=true`;
    const findBeforeResponse = await fetch(findUrl, { headers });
    const findBeforeBody: { result: { items: { id: number }[] } } =
      await findBeforeResponse.json();
    expect(findBeforeBody.result.items.length).toBeGreaterThan(0);
    const deleteResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments`,
      {
        body: JSON.stringify({ filters: { id: [] } }),
        headers,
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    const deleteBody = await deleteResponse.json();
    expect(deleteBody.result).toEqual({ count: 0 });
    const findAfterResponse = await fetch(findUrl, { headers });
    const findAfterBody: { result: { items: { id: number }[] } } =
      await findAfterResponse.json();
    expect(findAfterBody.result.items).toEqual(findBeforeBody.result.items);
  });
  it("should delete one student's rating of a course, return the deleted rating and leave the other ratings of the course", async () => {
    const user1Id = (
      await findUserByEmail(adminAccessToken, 'user1@node-c.com')
    ).id;
    const deleteResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseRatings`,
      {
        body: JSON.stringify({
          filters: { courseId: 2, userId: user1Id },
          returnOriginalItems: true
        }),
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    const deleteBody: {
      result: { count: number; originalItems: TestCourseRating[] };
    } = await deleteResponse.json();
    const countResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseRatings/count?filters[courseId]=2`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    expect(deleteBody.result.count).toEqual(1);
    expect(deleteBody.result.originalItems).toEqual([
      expect.objectContaining({ courseId: 2, rating: 3, userId: user1Id })
    ]);
    expect(countResponse.status).toEqual(HttpStatus.OK);
    expect(await countResponse.json()).toEqual({ result: 1 });
  });
});
