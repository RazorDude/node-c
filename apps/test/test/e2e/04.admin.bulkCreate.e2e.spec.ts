/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { type Cluster, type Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  TestCourse,
  TestCourseBookmark,
  TestCourseWithLessons,
  TestRedisStoreSummary,
  TestRedisTopology
} from './common/e2e.common.definitions.js';
import {
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  COURSE_TTL_IN_SECONDS,
  REDIS_TOPOLOGY_COURSE_IDS,
  REDIS_TOPOLOGY_MODULE_CASES,
  connectToCacheHashmap,
  connectToRedisCluster,
  connectToRedisSentinel,
  countRedisKeysPerNode,
  deleteStoredCourseBookmarks,
  findAllCourseIds,
  findCourseAuditLogs,
  getCourseIds,
  getStoredCourseBookmarks,
  loginUser,
  requestCourseBookmarks,
  requestCoursesWithBody
} from './common/e2e.common.js';

describe('NodeC.Apps.Test.CoursePlatformDelegated - admin - bulkCreate', () => {
  const userId = 999923;
  let adminAccessToken = '';
  let client: Redis;
  let clusterClient: Cluster;
  let sentinelClient: Redis;
  beforeAll(async () => {
    adminAccessToken = await loginUser('admin@node-c.com', 'AdminPassword');
    client = await connectToCacheHashmap();
    clusterClient = await connectToRedisCluster();
    sentinelClient = await connectToRedisSentinel();
  });
  afterAll(async () => {
    await deleteStoredCourseBookmarks(client, [userId]);
    client.disconnect();
    clusterClient.disconnect();
    sentinelClient.disconnect();
  });
  it('should bulk create courses in the DB', async () => {
    const dataPreBulkCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreBulkCreateBody = await dataPreBulkCreate.json();
    const benchmarkOldId = dataPreBulkCreateBody.result.items[0].id + 2;
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/bulk`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: [
            {
              courseTypeId: 1,
              name: 'Test bulk create course'
            },
            {
              courseTypeId: 2,
              name: 'Test bulk create course 2'
            },
            {
              courseTypeId: 1,
              lessons: [{ id: 9 }],
              name: 'Test bulk create course 3'
            },
            {
              courseTypeId: 2,
              name: 'Test bulk create course 4'
            },
            {
              courseTypeId: 1,
              lessons: [{ id: 7 }, { id: 9 }],
              name: 'Test bulk create course 5'
            },
            {
              courseTypeId: 2,
              name: 'Test bulk create course 6'
            }
          ]
        }),
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveLength(6);
    for (let i = 0; i < 6; i++) {
      expect(responseBody.result[i].id).toEqual(benchmarkOldId + i);
      expect(responseBody.result[i].courseTypeId).toEqual(i % 2 === 0 ? 1 : 2);
    }
    const dataPostBulkCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostBulkCreateBody = await dataPostBulkCreate.json();
    expect(dataPostBulkCreateBody.result.items.length).toEqual(
      dataPreBulkCreateBody.result.items.length + 6
    );
  });
  it('should save the lessons of the bulk created courses through the many-to-many relation, only for the courses that have them', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&include[]=lessons`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const createdCourses: TestCourseWithLessons[] = (
      await response.json()
    ).result.items.slice(0, 6);
    const courseLessonIds: Record<string, number[]> = {};
    for (const createdCourse of createdCourses) {
      const lessonIds: number[] = [];
      const lessons = createdCourse.lessons;
      for (const lesson of lessons) {
        lessonIds.push(lesson.id);
      }
      courseLessonIds[createdCourse.name] = lessonIds.sort((a, b) => a - b);
    }
    expect(courseLessonIds).toEqual({
      'Test bulk create course': [],
      'Test bulk create course 2': [],
      'Test bulk create course 3': [9],
      'Test bulk create course 4': [],
      'Test bulk create course 5': [7, 9],
      'Test bulk create course 6': []
    });
  });
  it('should write an audit log entry for each course bulk created in the DB', async () => {
    const dataPostBulkCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const createdCourses: TestCourse[] = (
      await dataPostBulkCreate.json()
    ).result.items.slice(0, 6);
    for (const i in createdCourses) {
      const createdCourse = createdCourses[i];
      const auditLogs = await findCourseAuditLogs(
        adminAccessToken,
        String(createdCourse.id),
        'create'
      );
      expect(auditLogs).toHaveLength(1);
      expect(auditLogs[0].dataAfter.id).toEqual(createdCourse.id);
      expect(auditLogs[0].dataAfter.name).toEqual(createdCourse.name);
    }
  });
  it('should throw an error for a duplicate in one of the items - no items should be created', async () => {
    const dataPreBulkCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreBulkCreateBody = await dataPreBulkCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/bulk`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: [
            {
              courseTypeId: 1,
              name: 'Test create course'
            },
            {
              courseTypeId: 2,
              name: 'Test bulk create course 2'
            }
          ]
        }),
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      "[RBDEntityService][ER_DUP_ENTRY]: Duplicate entry '1-Test create course' for key 'COURSES_UNIQUE_IDX_0'."
    );
    const dataPostBulkCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostBulkCreateBody = await dataPostBulkCreate.json();
    expect(dataPostBulkCreateBody.result.items.length).toEqual(
      dataPreBulkCreateBody.result.items.length
    );
  });
  it('should throw an error for a missing field in one of the items - no items should be created', async () => {
    const dataPreBulkCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreBulkCreateBody = await dataPreBulkCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/bulk`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: [
            {
              courseTypeId: 1,
              name: 'Test create course nofail'
            },
            {
              courseTypeId: 2
            }
          ]
        }),
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      "[RBDEntityService][ER_NO_DEFAULT_FOR_FIELD]: Field 'name' doesn't have a default value."
    );
    const dataPostBulkCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostBulkCreateBody = await dataPostBulkCreate.json();
    expect(dataPostBulkCreateBody.result.items.length).toEqual(
      dataPreBulkCreateBody.result.items.length
    );
  });
  it('should bulk create courses in the cache', async () => {
    const dataPreBulkCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreBulkCreateBody = await dataPreBulkCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/bulk`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: [
            {
              courseTypeId: 1,
              name: 'Test bulk create course'
            },
            {
              courseTypeId: 2,
              name: 'Test bulk create course 2'
            }
          ],
          dataServices: ['cache']
        }),
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveLength(2);
    expect(responseBody.result[0].id).toEqual(
      dataPreBulkCreateBody.result.items[0].id + 1
    );
    expect(responseBody.result[0].courseTypeId).toEqual(1);
    expect(responseBody.result[0].name).toEqual('Test bulk create course');
    expect(responseBody.result[1].id).toEqual(
      dataPreBulkCreateBody.result.items[0].id + 2
    );
    expect(responseBody.result[1].courseTypeId).toEqual(2);
    expect(responseBody.result[1].name).toEqual('Test bulk create course 2');
    const dataPostBulkCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostBulkCreateBody = await dataPostBulkCreate.json();
    expect(dataPostBulkCreateBody.result.items.length).toEqual(
      dataPreBulkCreateBody.result.items.length + 2
    );
  });
  it('should bulk create courses in the cache again, with the generated ids continuing from the previous ones', async () => {
    const firstResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/bulk`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: [{ courseTypeId: 1, name: 'Test bulk create course 3' }],
          dataServices: ['cache']
        }),
        method: HttpMethod.POST
      }
    );
    expect(firstResponse.status).toEqual(HttpStatus.CREATED);
    const firstResponseBody = await firstResponse.json();
    const secondResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/bulk`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: [{ courseTypeId: 2, name: 'Test bulk create course 4' }],
          dataServices: ['cache']
        }),
        method: HttpMethod.POST
      }
    );
    expect(secondResponse.status).toEqual(HttpStatus.CREATED);
    const secondResponseBody = await secondResponse.json();
    expect(secondResponseBody.result).toHaveLength(1);
    expect(secondResponseBody.result[0].id).toEqual(
      firstResponseBody.result[0].id + 1
    );
    expect(secondResponseBody.result[0].name).toEqual(
      'Test bulk create course 4'
    );
  });
  // TODO: bulk create courses in the DB, then the cache using the input data - when the relevant functionality is implemented in the DomainEntityService
  it("should bulk create courses in the DB and NOT in the cache due to runOnNoFirstServiceResultOnly not being provided (it's true by default)", async () => {
    const dataPreBulkCreateDB = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreBulkCreateDBBody = await dataPreBulkCreateDB.json();
    // it's +3 here, instead of +1, due to the errors being thrown in the previous tests increasing the auto-increment
    const benchmarkOldIdDB = dataPreBulkCreateDBBody.result.items[0].id + 3;
    const dataPreBulkCreateCache = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreBulkCreateCacheBody = await dataPreBulkCreateCache.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/bulk`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: [
            {
              courseTypeId: 1,
              name: 'Test bulk create course - 2 services, variant 1'
            },
            {
              courseTypeId: 2,
              name: 'Test bulk create course 2 - 2 services, variant 1'
            }
          ],
          dataServices: ['main', 'cache']
        }),
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveLength(2);
    expect(responseBody).toHaveProperty('resultsByService');
    expect(Object.keys(responseBody.resultsByService).length).toEqual(0);
    for (let i = 0; i < 2; i++) {
      expect(responseBody.result[i].id).toEqual(benchmarkOldIdDB + i);
      expect(responseBody.result[i].courseTypeId).toEqual(i % 2 === 0 ? 1 : 2);
    }
    const dataPostBulkCreateDB = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostBulkCreateDBBody = await dataPostBulkCreateDB.json();
    expect(dataPostBulkCreateDBBody.result.items.length).toEqual(
      dataPreBulkCreateDBBody.result.items.length + 2
    );
    const dataPostBulkCreateCache = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostBulkCreateCacheBody = await dataPostBulkCreateCache.json();
    expect(dataPostBulkCreateCacheBody.result.items.length).toEqual(
      dataPreBulkCreateCacheBody.result.items.length
    );
  });
  it('should bulk create courses in the DB and NOT in the cache due to runOnNoFirstServiceResultOnly being provided as true', async () => {
    const dataPreBulkCreateDB = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreBulkCreateDBBody = await dataPreBulkCreateDB.json();
    const benchmarkOldIdDB = dataPreBulkCreateDBBody.result.items[0].id + 1;
    const dataPreBulkCreateCache = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreBulkCreateCacheBody = await dataPreBulkCreateCache.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/bulk`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: [
            {
              courseTypeId: 1,
              name: 'Test bulk create course - 2 services, variant 2'
            },
            {
              courseTypeId: 2,
              name: 'Test bulk create course 2 - 2 services, variant 2'
            }
          ],
          dataServices: ['main', 'cache'],
          optionsOverridesPerService: {
            cache: { runOnNoFirstServiceResultOnly: true }
          }
        }),
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveLength(2);
    expect(responseBody).toHaveProperty('resultsByService');
    expect(Object.keys(responseBody.resultsByService).length).toEqual(0);
    for (let i = 0; i < 2; i++) {
      expect(responseBody.result[i].id).toEqual(benchmarkOldIdDB + i);
      expect(responseBody.result[i].courseTypeId).toEqual(i % 2 === 0 ? 1 : 2);
    }
    const dataPostBulkCreateDB = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostBulkCreateDBBody = await dataPostBulkCreateDB.json();
    expect(dataPostBulkCreateDBBody.result.items.length).toEqual(
      dataPreBulkCreateDBBody.result.items.length + 2
    );
    const dataPostBulkCreateCache = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostBulkCreateCacheBody = await dataPostBulkCreateCache.json();
    expect(dataPostBulkCreateCacheBody.result.items.length).toEqual(
      dataPreBulkCreateCacheBody.result.items.length
    );
  });
  it('should bulk create courses in the DB and the cache using the first service (DB) data due to runOnNoFirstServiceResultOnly being set to false', async () => {
    const dataPreBulkCreateDB = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreBulkCreateDBBody = await dataPreBulkCreateDB.json();
    const benchmarkOldIdDB = dataPreBulkCreateDBBody.result.items[0].id + 1;
    const dataPreBulkCreateCache = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreBulkCreateCacheBody = await dataPreBulkCreateCache.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/bulk`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: [
            {
              courseTypeId: 1,
              name: 'Test bulk create course - 2 services, variant 3'
            },
            {
              courseTypeId: 2,
              name: 'Test bulk create course 2 - 2 services, variant 3'
            }
          ],
          dataServices: ['main', 'cache'],
          optionsOverridesByService: {
            cache: { runOnNoFirstServiceResultOnly: false }
          }
        }),
        method: HttpMethod.POST
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(HttpStatus.CREATED);
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveLength(2);
    expect(responseBody).toHaveProperty('resultsByService');
    expect(responseBody.resultsByService).toHaveProperty('cache');
    expect(responseBody.resultsByService.cache).toHaveLength(2);
    for (let i = 0; i < 2; i++) {
      expect(responseBody.result[i].id).toEqual(benchmarkOldIdDB + i);
      expect(responseBody.result[i].id).toEqual(
        responseBody.resultsByService.cache[i].id
      );
      expect(responseBody.result[i].courseTypeId).toEqual(i % 2 === 0 ? 1 : 2);
      expect(responseBody.result[i].courseTypeId).toEqual(
        responseBody.resultsByService.cache[i].courseTypeId
      );
      expect(responseBody.result[i].name).toEqual(
        responseBody.resultsByService.cache[i].name
      );
    }
    const dataPostBulkCreateDB = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostBulkCreateDBBody = await dataPostBulkCreateDB.json();
    expect(dataPostBulkCreateDBBody.result.items.length).toEqual(
      dataPreBulkCreateDBBody.result.items.length + 2
    );
    const dataPostBulkCreateCache = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostBulkCreateCacheBody = await dataPostBulkCreateCache.json();
    expect(dataPostBulkCreateCacheBody.result.items.length).toEqual(
      dataPreBulkCreateCacheBody.result.items.length + 2
    );
  });
  it('should bulk create the bookmarks of a user in the library of the user', async () => {
    const bookmarks = [
      { courseId: 1, userId },
      { courseId: 2, userId },
      { courseId: 3, userId }
    ];
    const { body, status } = await requestCourseBookmarks<{
      result: TestCourseBookmark[];
    }>(adminAccessToken, {
      body: { data: bookmarks },
      method: HttpMethod.POST,
      path: '/bulk'
    });
    expect(status).toEqual(HttpStatus.CREATED);
    expect(body.result).toEqual(bookmarks);
    expect(await getStoredCourseBookmarks(client, userId)).toEqual({
      library: { bookmarks },
      userId
    });
  });
  it('should keep the bookmark of an already bookmarked course as it is when bulk creating bookmarks, and save the others', async () => {
    const { body, status } = await requestCourseBookmarks<{
      result: TestCourseBookmark[];
    }>(adminAccessToken, {
      body: {
        data: [
          { courseId: 4, userId },
          { courseId: 3, label: 'Already bookmarked', userId }
        ]
      },
      method: HttpMethod.POST,
      path: '/bulk'
    });
    expect(status).toEqual(HttpStatus.CREATED);
    expect(body.result).toEqual([
      { courseId: 4, userId },
      { courseId: 3, userId }
    ]);
    expect(await getStoredCourseBookmarks(client, userId)).toEqual({
      library: {
        bookmarks: [
          { courseId: 1, userId },
          { courseId: 2, userId },
          { courseId: 3, userId },
          { courseId: 4, userId }
        ]
      },
      userId
    });
  });
  it('should bulk create courses with generated ids in the Redis cluster and sentinel modules', async () => {
    const data: { courseTypeId: number; name: string }[] = [];
    for (let i = 0; i < 10; i++) {
      data.push({ courseTypeId: 3, name: `Bulk course ${i}` });
    }
    for (const moduleCase of REDIS_TOPOLOGY_MODULE_CASES) {
      const { dataServiceName } = moduleCase;
      const { body, status } = await requestCoursesWithBody<{
        result: TestCourse[];
      }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
        body: { data, dataServices: [dataServiceName] },
        method: HttpMethod.POST,
        path: '/bulk'
      });
      expect(status).toEqual(HttpStatus.CREATED);
      const bulkCreatedIds = getCourseIds(body.result, true);
      expect(bulkCreatedIds).toHaveLength(10);
      for (const id of bulkCreatedIds) {
        expect(REDIS_TOPOLOGY_COURSE_IDS).not.toContain(id);
      }
      expect(await findAllCourseIds(adminAccessToken, dataServiceName)).toEqual(
        [...REDIS_TOPOLOGY_COURSE_IDS, ...bulkCreatedIds].sort((a, b) => a - b)
      );
    }
  });
  it('should store the courses in the stores of the Redis cluster and sentinel modules', async () => {
    for (const moduleCase of REDIS_TOPOLOGY_MODULE_CASES) {
      const {
        dataServiceName,
        expectedStoreSummary,
        storeKeyPrefix,
        topology,
        useHashmap
      } = moduleCase;
      const rawClient =
        topology === TestRedisTopology.Cluster ? clusterClient : sentinelClient;
      let storeSummary: TestRedisStoreSummary;
      if (useHashmap) {
        const fields = await rawClient.hkeys(storeKeyPrefix);
        const courseFields: string[] = [];
        for (const field of fields) {
          if (field.startsWith('course-')) {
            courseFields.push(field);
          }
        }
        const { nodesWithKeys } = await countRedisKeysPerNode(
          rawClient,
          storeKeyPrefix
        );
        const [fieldTTL] =
          courseFields.length > 0
            ? await rawClient.httl(storeKeyPrefix, 'FIELDS', 1, courseFields[0])
            : [];
        storeSummary = {
          courseCount: courseFields.length,
          coursesExpire: typeof fieldTTL === 'number' && fieldTTL > 0,
          nodesWithCourses: nodesWithKeys
        };
      } else {
        const { keyCount, nodesWithKeys } = await countRedisKeysPerNode(
          rawClient,
          `${storeKeyPrefix}-course-*`
        );
        const ttl = await rawClient.ttl(
          `${storeKeyPrefix}-course-${REDIS_TOPOLOGY_COURSE_IDS[0]}`
        );
        storeSummary = {
          courseCount: keyCount,
          coursesExpire: ttl > 0 && ttl <= COURSE_TTL_IN_SECONDS,
          nodesWithCourses: nodesWithKeys
        };
      }
      const courseIds = await findAllCourseIds(
        adminAccessToken,
        dataServiceName
      );
      expect(storeSummary).toEqual({
        ...expectedStoreSummary,
        courseCount: courseIds.length
      });
    }
  });
});
