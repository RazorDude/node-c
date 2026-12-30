/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { type Cluster, type Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { Constants } from '../../src/common/definitions/common.constants.js';

import { DataCacheHashmapUserTournamentsProgressStatus } from '../../src/data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.definitions.js';

import {
  TestCourse,
  TestCourseWithLessons,
  TestRedisStoreSummary,
  TestRedisTopology,
  TestUserCourseProgress,
  TestUserTournamentProgress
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
  deleteStoredUserTournamentsProgress,
  findAllCourseIds,
  findCourseAuditLogs,
  findTournamentId,
  getCourseIds,
  getStoredUserTournamentsProgress,
  loginUser,
  requestCoursesWithBody,
  requestUserTournamentsProgress
} from './common/e2e.common.js';

describe('NodeC.Apps.Test.CoursePlatformDelegated - admin - bulkCreate', () => {
  const userId = 999923;
  let adminAccessToken = '';
  let chessBlitzTournamentId = 0;
  let chessOpenTournamentId = 0;
  let client: Redis;
  let clusterClient: Cluster;
  let goMastersTournamentId = 0;
  let sentinelClient: Redis;
  beforeAll(async () => {
    adminAccessToken = await loginUser('admin@node-c.com', 'AdminPassword');
    client = await connectToCacheHashmap();
    clusterClient = await connectToRedisCluster();
    sentinelClient = await connectToRedisSentinel();
    chessBlitzTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Blitz'
    );
    chessOpenTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Open'
    );
    goMastersTournamentId = await findTournamentId(
      adminAccessToken,
      'Go Masters'
    );
  });
  afterAll(async () => {
    await deleteStoredUserTournamentsProgress(client, [userId]);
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
  it('should assign the tags that the request names by their ids to the bulk created courses', async () => {
    const tagIds: number[] = [];
    const tagNames = ['bulkTag1', 'bulkTag2'];
    for (const name of tagNames) {
      const tagResponse = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseTags`,
        {
          body: JSON.stringify({ data: { name } }),
          headers: {
            authorization: `Bearer ${adminAccessToken}`,
            'content-type': 'application/json'
          },
          method: HttpMethod.POST.toUpperCase()
        }
      );
      expect(tagResponse.status).toEqual(HttpStatus.CREATED);
      tagIds.push((await tagResponse.json()).result.id);
    }
    const { body, status } = await requestCoursesWithBody<{
      result: TestCourse[];
    }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
      body: {
        data: [
          {
            courseTypeId: 1,
            name: 'Test bulk create course with tags',
            tags: [{ id: tagIds[0] }, { id: tagIds[1] }]
          },
          {
            courseTypeId: 1,
            name: 'Test bulk create course with tags 2',
            tags: [{ id: tagIds[1] }]
          }
        ]
      },
      method: HttpMethod.POST,
      path: '/bulk'
    });
    expect(status).toEqual(HttpStatus.CREATED);
    expect(body.result).toHaveLength(2);
    const coursesResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[name][$like]=${encodeURIComponent('Test bulk create course with tags%')}&include[]=tags&findAll=true&orderBy[id]=asc`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(coursesResponse.status).toEqual(HttpStatus.OK);
    const coursesBody: {
      result: { items: (TestCourse & { tags: { name: string }[] })[] };
    } = await coursesResponse.json();
    const tagNamesOfCourses: string[][] = [];
    for (const course of coursesBody.result.items) {
      const courseTagNames: string[] = [];
      for (const tag of course.tags) {
        courseTagNames.push(tag.name);
      }
      tagNamesOfCourses.push(courseTagNames.sort());
    }
    expect(tagNamesOfCourses).toEqual([['bulkTag1', 'bulkTag2'], ['bulkTag2']]);
  });
  it("should return the database's foreign key error when bulk creating courses with a category that does not exist - no items should be created", async () => {
    const courseName = 'Test bulk create course with a category';
    const { body, status } = await requestCoursesWithBody<{ error: string }>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: [
            { categoryId: 1, courseTypeId: 1, name: `${courseName} 1` },
            { categoryId: 999, courseTypeId: 1, name: `${courseName} 2` }
          ]
        },
        method: HttpMethod.POST,
        path: '/bulk'
      }
    );
    expect(status).toEqual(HttpStatus.BAD_REQUEST);
    expect(body.error).toContain('[RBDEntityService][ER_NO_REFERENCED_ROW_2]');
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[name][$like]=${encodeURIComponent(`${courseName}%`)}&findAll=true`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.items).toEqual([]);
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
    // it's +5 here, instead of +1, due to the errors being thrown in the previous tests increasing the auto-increment
    const benchmarkOldIdDB = dataPreBulkCreateDBBody.result.items[0].id + 5;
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
  it('should let a user join several tournaments at once', async () => {
    const progressItems = [
      {
        progress: 0,
        status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
        tournamentId: chessOpenTournamentId,
        userId
      },
      {
        progress: 100,
        status: DataCacheHashmapUserTournamentsProgressStatus.Completed,
        tournamentId: goMastersTournamentId,
        userId
      }
    ];
    const { body, status } = await requestUserTournamentsProgress<{
      result: TestUserTournamentProgress[];
    }>(adminAccessToken, {
      body: {
        data: [
          { progress: 0, tournamentId: chessOpenTournamentId, userId },
          { progress: 100, tournamentId: goMastersTournamentId, userId }
        ]
      },
      method: HttpMethod.POST,
      path: '/bulk'
    });
    expect(status).toEqual(HttpStatus.CREATED);
    expect(body.result).toEqual(progressItems);
    expect(await getStoredUserTournamentsProgress(client, userId)).toEqual({
      tournaments: { data: progressItems }
    });
  });
  it('should keep the progress of a tournament that the user already joined and leave it out of the result when the user joins several tournaments at once, and save the others', async () => {
    const chessBlitzProgress = {
      progress: 0,
      status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
      tournamentId: chessBlitzTournamentId,
      userId
    };
    const { body, status } = await requestUserTournamentsProgress<{
      result: TestUserTournamentProgress[];
    }>(adminAccessToken, {
      body: {
        data: [
          { progress: 0, tournamentId: chessBlitzTournamentId, userId },
          { progress: 0, tournamentId: goMastersTournamentId, userId }
        ]
      },
      method: HttpMethod.POST,
      path: '/bulk'
    });
    expect(status).toEqual(HttpStatus.CREATED);
    expect(body.result).toEqual([chessBlitzProgress]);
    expect(await getStoredUserTournamentsProgress(client, userId)).toEqual({
      tournaments: {
        data: [
          {
            progress: 0,
            status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
            tournamentId: chessOpenTournamentId,
            userId
          },
          {
            progress: 100,
            status: DataCacheHashmapUserTournamentsProgressStatus.Completed,
            tournamentId: goMastersTournamentId,
            userId
          },
          chessBlitzProgress
        ]
      }
    });
  });
  it('should throw an error when a user joins several tournaments at once and one of them does not exist - no progress should be saved', async () => {
    const storedProgressBefore = await getStoredUserTournamentsProgress(
      client,
      userId
    );
    const { body, status } = await requestUserTournamentsProgress<{
      error: string;
    }>(adminAccessToken, {
      body: {
        data: [
          { progress: 0, tournamentId: chessBlitzTournamentId, userId },
          { progress: 0, tournamentId: 999999, userId }
        ]
      },
      method: HttpMethod.POST,
      path: '/bulk'
    });
    expect(status).toEqual(HttpStatus.BAD_REQUEST);
    expect(body.error).toEqual("Some of the tournaments don't exist.");
    expect(await getStoredUserTournamentsProgress(client, userId)).toEqual(
      storedProgressBefore
    );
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
        const [fieldTTL] = await rawClient.httl(
          storeKeyPrefix,
          'FIELDS',
          1,
          courseFields[0]
        );
        storeSummary = {
          courseCount: courseFields.length,
          coursesExpire: fieldTTL > 0,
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
  it('should create a course only once when several requests with the same id arrive at the same moment', async () => {
    const createPromises: Promise<{
      body: { error?: string };
      status: number;
    }>[] = [];
    for (let i = 0; i < 5; i++) {
      createPromises.push(
        requestCoursesWithBody(
          BASE_URL_COURSE_PLATFORM_DELEGATED,
          adminAccessToken,
          {
            body: {
              data: { courseTypeId: 1, id: 2001, name: `Simultaneous ${i}` },
              dataServices: ['cacheClusterHashmap']
            },
            method: HttpMethod.POST,
            path: ''
          }
        )
      );
    }
    const createResponses = await Promise.all(createPromises);
    let createdCount = 0;
    for (const createResponse of createResponses) {
      const { body, status } = createResponse;
      if (status === HttpStatus.CREATED) {
        createdCount++;
        continue;
      }
      expect(status).toEqual(HttpStatus.BAD_REQUEST);
      expect(body.error).toEqual(
        '[RedisEntityRepositoryServicecourse][Unique Error]: An entry already exists for key 2001.'
      );
    }
    expect(createdCount).toEqual(1);
  });
  it('should give every course its own generated id when several bulk creates arrive at the same moment', async () => {
    const data = [
      { courseTypeId: 3, name: 'Simultaneous bulk course 0' },
      { courseTypeId: 3, name: 'Simultaneous bulk course 1' },
      { courseTypeId: 3, name: 'Simultaneous bulk course 2' }
    ];
    const idsBefore = await findAllCourseIds(
      adminAccessToken,
      'cacheClusterHashmap'
    );
    const bulkCreatePromises: Promise<{
      body: { result: TestCourse[] };
      status: number;
    }>[] = [];
    for (let i = 0; i < 5; i++) {
      bulkCreatePromises.push(
        requestCoursesWithBody(
          BASE_URL_COURSE_PLATFORM_DELEGATED,
          adminAccessToken,
          {
            body: { data, dataServices: ['cacheClusterHashmap'] },
            method: HttpMethod.POST,
            path: '/bulk'
          }
        )
      );
    }
    const bulkCreateResponses = await Promise.all(bulkCreatePromises);
    const createdIds: number[] = [];
    for (const bulkCreateResponse of bulkCreateResponses) {
      const { body, status } = bulkCreateResponse;
      expect(status).toEqual(HttpStatus.CREATED);
      createdIds.push(...getCourseIds(body.result, true));
    }
    expect(new Set(createdIds).size).toEqual(15);
    expect(
      await findAllCourseIds(adminAccessToken, 'cacheClusterHashmap')
    ).toEqual([...idsBefore, ...createdIds].sort((a, b) => a - b));
    // the later files expect only the courses of the earlier cases
    const deleteResponse = await requestCoursesWithBody<{
      result: { count: number };
    }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
      body: {
        dataServices: ['cacheClusterHashmap'],
        filters: { id: [2001, ...createdIds] }
      },
      method: HttpMethod.DELETE,
      path: ''
    });
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    expect(deleteResponse.body.result.count).toEqual(16);
  });
  it("should save a user's progress in several courses in one transaction, keep the items of each user in the user's hash slot and find them by the user", async () => {
    const progressUserIds = [999951, 999952];
    const headers = {
      authorization: `Bearer ${adminAccessToken}`,
      'content-type': 'application/json'
    };
    for (const progressUserId of progressUserIds) {
      const progressItems = [
        { courseId: 1, progress: 10, userId: progressUserId },
        { courseId: 2, progress: 20, userId: progressUserId },
        { courseId: 3, progress: 30, userId: progressUserId }
      ];
      const bulkCreateResponse = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userCourseProgress/bulk`,
        {
          body: JSON.stringify({ data: progressItems }),
          headers,
          method: HttpMethod.POST
        }
      );
      const bulkCreateBody: { result: TestUserCourseProgress[] } =
        await bulkCreateResponse.json();
      const { keyCount, nodesWithKeys } = await countRedisKeysPerNode(
        clusterClient,
        `${Constants.DATA_CACHE_CLUSTER_STORE_KEY}-userCourseProgress-{${progressUserId}}-*`
      );
      const findResponse = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userCourseProgress?filters[userId]=${progressUserId}&findAll=true&individualSearch=false`,
        { headers }
      );
      const findBody: { result: { items: TestUserCourseProgress[] } } =
        await findResponse.json();
      expect(bulkCreateResponse.status).toEqual(HttpStatus.CREATED);
      expect(bulkCreateBody.result).toEqual(
        expect.arrayContaining([
          expect.objectContaining(progressItems[0]),
          expect.objectContaining(progressItems[1]),
          expect.objectContaining(progressItems[2])
        ])
      );
      expect(keyCount).toEqual(3);
      expect(nodesWithKeys).toEqual(1);
      expect(findResponse.status).toEqual(HttpStatus.OK);
      expect(findBody.result.items).toHaveLength(3);
      expect(findBody.result.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining(progressItems[0]),
          expect.objectContaining(progressItems[1]),
          expect.objectContaining(progressItems[2])
        ])
      );
    }
  });
});
