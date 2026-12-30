/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { type Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { Constants } from '../../src/common/definitions/common.constants.js';

import { DataCacheHashmapUserTournamentsProgressStatus } from '../../src/data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.definitions.js';

import {
  TestCourse,
  TestCourseListResponseBody,
  TestCourseRating,
  TestCourseWithLessons,
  TestRouteRequest,
  TestTournament,
  TestUserTournamentProgress
} from './common/e2e.common.definitions.js';
import {
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  REDIS_TOPOLOGY_COURSE_IDS,
  REDIS_TOPOLOGY_MODULE_CASES,
  USER_TOURNAMENTS_PROGRESS_TTL_IN_SECONDS,
  connectToCacheHashmap,
  connectToRedisSentinel,
  deleteStoredUserTournamentsProgress,
  findAllCourseIds,
  findCourse,
  findCourseAuditLogs,
  findCoursesPage,
  findDBLessonIds,
  findUserByEmail,
  getCourseIds,
  getStoredUserTournamentsProgress,
  getUserTournamentsProgressTTL,
  loginUser,
  requestCourses,
  requestCoursesWithBody,
  requestUserTournamentsProgress,
  setStoredUserTournamentsProgress
} from './common/e2e.common.js';

const PAGINATION_COURSE_IDS = [101, 102, 103, 104, 105];
const PAGINATION_COURSE_IDS_FILTER_QUERY =
  'filters[id][]=101&filters[id][]=102&filters[id][]=103&filters[id][]=104&filters[id][]=105';
const PAGINATION_COURSE_NAME = 'Pagination course';
const PAGINATION_COURSE_NAME_FILTER_QUERY = `filters[name]=${encodeURIComponent(PAGINATION_COURSE_NAME)}`;

function definePaginationTests(dataServiceName: string): void {
  let accessToken = '';
  beforeAll(async () => {
    accessToken = await loginUser('admin@node-c.com', 'AdminPassword');
  });
  it('should create the pagination test courses', async () => {
    for (let i = 0; i < PAGINATION_COURSE_IDS.length; i++) {
      const { status } = await requestCoursesWithBody(
        BASE_URL_COURSE_PLATFORM_DELEGATED,
        accessToken,
        {
          body: {
            data: {
              courseTypeId: i % 2 === 0 ? 7 : 8,
              id: PAGINATION_COURSE_IDS[i],
              name: PAGINATION_COURSE_NAME
            },
            dataServices: [dataServiceName]
          },
          method: HttpMethod.POST,
          path: ''
        }
      );
      expect(status).toEqual(HttpStatus.CREATED);
    }
  });
  it('should page through the courses of a wildcard search without skipping or repeating any', async () => {
    const allItems = (
      await findCoursesPage(
        accessToken,
        dataServiceName,
        `findAll=true&individualSearch=false&${PAGINATION_COURSE_NAME_FILTER_QUERY}`
      )
    ).items;
    const pagedIds: number[] = [];
    const expectedPageSizes = [2, 2, 1];
    for (let i = 0; i < expectedPageSizes.length; i++) {
      const result = await findCoursesPage(
        accessToken,
        dataServiceName,
        `individualSearch=false&${PAGINATION_COURSE_NAME_FILTER_QUERY}&page=${i + 1}&perPage=2`
      );
      expect(result.items).toHaveLength(expectedPageSizes[i]);
      expect(result.more).toEqual(i < expectedPageSizes.length - 1);
      expect(result.totalCount).toEqual(PAGINATION_COURSE_IDS.length);
      pagedIds.push(...getCourseIds(result.items));
    }
    expect(pagedIds.sort((a, b) => a - b)).toEqual(PAGINATION_COURSE_IDS);
    expect(getCourseIds(allItems, true)).toEqual(PAGINATION_COURSE_IDS);
  });
  it('should return no courses for a page after the last one', async () => {
    const queries = [
      `individualSearch=false&${PAGINATION_COURSE_NAME_FILTER_QUERY}`,
      `individualSearch=true&${PAGINATION_COURSE_IDS_FILTER_QUERY}`
    ];
    for (const query of queries) {
      const result = await findCoursesPage(
        accessToken,
        dataServiceName,
        `${query}&page=4&perPage=2`
      );
      expect(result.items).toEqual([]);
      expect(result.more).toEqual(false);
      expect(result.totalCount).toEqual(PAGINATION_COURSE_IDS.length);
    }
  });
  it('should return all courses in one page when perPage is larger than their count', async () => {
    const queries = [
      `individualSearch=false&${PAGINATION_COURSE_NAME_FILTER_QUERY}`,
      `individualSearch=true&${PAGINATION_COURSE_IDS_FILTER_QUERY}`
    ];
    for (const query of queries) {
      const result = await findCoursesPage(
        accessToken,
        dataServiceName,
        `${query}&page=1&perPage=10`
      );
      expect(getCourseIds(result.items, true)).toEqual(PAGINATION_COURSE_IDS);
      expect(result.more).toEqual(false);
      expect(result.totalCount).toEqual(PAGINATION_COURSE_IDS.length);
    }
  });
  it('should page through the courses of an individual search in the order of the id filter', async () => {
    const expectedPages = [
      { ids: [101, 102], more: true },
      { ids: [103, 104], more: true },
      { ids: [105], more: false }
    ];
    for (let i = 0; i < expectedPages.length; i++) {
      const { ids, more } = expectedPages[i];
      const result = await findCoursesPage(
        accessToken,
        dataServiceName,
        `individualSearch=true&${PAGINATION_COURSE_IDS_FILTER_QUERY}&page=${i + 1}&perPage=2`
      );
      expect(getCourseIds(result.items)).toEqual(ids);
      expect(result.more).toEqual(more);
    }
  });
  it('should page through the matches of an individual search with a non-primary key filter, not through its keys', async () => {
    const expectedPages = [
      { ids: [101, 103], more: true },
      { ids: [105], more: false }
    ];
    for (let i = 0; i < expectedPages.length; i++) {
      const { ids, more } = expectedPages[i];
      const result = await findCoursesPage(
        accessToken,
        dataServiceName,
        `individualSearch=true&${PAGINATION_COURSE_IDS_FILTER_QUERY}&filters[courseTypeId]=7&page=${i + 1}&perPage=2`
      );
      expect(getCourseIds(result.items)).toEqual(ids);
      expect(result.more).toEqual(more);
      expect(result.totalCount).toEqual(3);
    }
  });
  it('should return one page with the total count when the only filter is a single primary key', async () => {
    const result = await findCoursesPage(
      accessToken,
      dataServiceName,
      `filters[id]=${PAGINATION_COURSE_IDS[0]}&page=1&perPage=2`
    );
    expect(getCourseIds(result.items)).toEqual([PAGINATION_COURSE_IDS[0]]);
    expect(result.more).toEqual(false);
    expect(result.totalCount).toEqual(1);
  });
}

describe('NodeC.Apps.Test.CoursePlatformDelegated - admin - create and multi-service find', () => {
  // values that no route writes, such as the ones that another app version could leave behind
  const invalidContainerCases = [
    {
      error:
        "[RedisEntityRepositoryServiceuserTournamentsProgress][Save Error]: The item can't be created, since the nested object container path matches 2 arrays.",
      storedValue: { tournaments: [{ data: [] }, { data: [] }] },
      userId: 999924
    },
    {
      error:
        "[RedisEntityRepositoryServiceuserTournamentsProgress][Save Error]: The value at tournaments.data isn't an array.",
      storedValue: { tournaments: { data: 'none' } },
      userId: 999925
    },
    {
      error:
        "[RedisEntityRepositoryServiceuserTournamentsProgress][Save Error]: The inner item array at tournaments.data can't be created.",
      storedValue: { tournaments: [] },
      userId: 999926
    }
  ];
  const newUserId = 999922;
  const primitiveProgressUserId = 999942;
  const tournaments = [
    {
      categories: ['chess', 'online'],
      name: 'Chess Open',
      rules: { rounds: 7, draw: 1, win: 3 },
      startsAt: '2027-03-01T10:00:00.000Z'
    },
    {
      categories: ['go'],
      name: 'Go Masters',
      rules: { rounds: 5, win: 1 },
      startsAt: '2027-04-01T10:00:00.000Z'
    },
    {
      categories: ['chess'],
      name: 'Chess Blitz',
      rules: { rounds: 9, win: 1 },
      startsAt: '2027-05-01T10:00:00.000Z'
    }
  ];
  const userId = 999921;
  let adminAccessToken = '';
  let chessBlitzTournamentId = 0;
  let chessOpenTournamentId = 0;
  let client: Redis;
  let goMastersTournamentId = 0;
  let sentinelClient: Redis;
  beforeAll(async () => {
    adminAccessToken = await loginUser('admin@node-c.com', 'AdminPassword');
    client = await connectToCacheHashmap();
    sentinelClient = await connectToRedisSentinel();
  });
  afterAll(async () => {
    const invalidContainerUserIds: number[] = [];
    for (const invalidContainerCase of invalidContainerCases) {
      invalidContainerUserIds.push(invalidContainerCase.userId);
    }
    await deleteStoredUserTournamentsProgress(client, invalidContainerUserIds);
    client.disconnect();
    sentinelClient.disconnect();
  });
  it('should throw an error when attempting to create a course without a required field', async () => {
    const dataPreCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreCreateBody = await dataPreCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            courseTypeId: 1
          }
        }),
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(400);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      "[RBDEntityService][ER_NO_DEFAULT_FOR_FIELD]: Field 'name' doesn't have a default value."
    );
    const dataPostCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostCreateBody = await dataPostCreate.json();
    expect(dataPostCreateBody.result.items.length).toEqual(
      dataPreCreateBody.result.items.length
    );
  });
  it('should return an error with status 400 when the body of a course creation is an array', async () => {
    const { status } = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: [{ data: { courseTypeId: 1, name: 'Array body course' } }],
        method: HttpMethod.POST,
        path: ''
      }
    );
    expect(status).toEqual(HttpStatus.BAD_REQUEST);
  });
  it('should throw an error when attempting to create a course with a relation field for a relation value that does not exist', async () => {
    const dataPreCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreCreateBody = await dataPreCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            courseTypeId: 25,
            name: 'This will fail'
          }
        }),
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(400);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[RBDEntityService][ER_NO_REFERENCED_ROW_2]: Cannot add or update a child row: a foreign key constraint fails (`node_c_apps_test_main_e2e`.`courses`, CONSTRAINT `FK_7d0effe56712c9f8d73b99f319c` FOREIGN KEY (`courseTypeId`) REFERENCES `courseTypes` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION).'
    );
    const dataPostCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostCreateBody = await dataPostCreate.json();
    expect(dataPostCreateBody.result.items.length).toEqual(
      dataPreCreateBody.result.items.length
    );
  });
  it('should create a course in the DB', async () => {
    const dataPreCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreCreateBody = await dataPreCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            courseTypeId: 1,
            lessons: [{ id: 7 }, { id: 8 }],
            name: 'Test create course'
          }
        }),
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.CREATED);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.id).toEqual(
      dataPreCreateBody.result.items[0].id + 2
    );
    expect(responseBody.result.courseTypeId).toEqual(1);
    expect(responseBody.result.name).toEqual('Test create course');
    const dataPostCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostCreateBody = await dataPostCreate.json();
    expect(dataPostCreateBody.result.items.length).toEqual(
      dataPreCreateBody.result.items.length + 1
    );
  });
  it('should return only the courses that were added since a given moment, and only the ones that were added between two moments', async () => {
    const allCoursesResponse = await requestCourses<TestCourseListResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      '?findAll=true&orderBy[id]=desc'
    );
    const allCourses = allCoursesResponse.body.result.items;
    let createdCourse = allCourses[0];
    let firstCreatedAt = allCourses[0].createdAt || '';
    for (const course of allCourses) {
      if (course.name === 'Test create course') {
        createdCourse = course;
      }
      if (new Date(course.createdAt || '') < new Date(firstCreatedAt)) {
        firstCreatedAt = course.createdAt || '';
      }
    }
    const from = createdCourse.createdAt || '';
    const fromTime = new Date(from).getTime();
    // the API returns milliseconds and the DB stores microseconds, so the end of a period is a full second
    const toTime = (Math.floor(fromTime / 1000) + 1) * 1000;
    const to = new Date(toTime).toISOString();
    const expectedAddedSinceIds: number[] = [];
    const expectedAddedBetweenIds: number[] = [];
    for (const course of allCourses) {
      const createdAtTime = new Date(course.createdAt || '').getTime();
      if (createdAtTime >= fromTime) {
        expectedAddedSinceIds.push(course.id);
      }
      if (createdAtTime <= toTime) {
        expectedAddedBetweenIds.push(course.id);
      }
    }
    const addedSinceResponse = await requestCourses<TestCourseListResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      `?findAll=true&orderBy[id]=desc&filters[createdAt][$gte]=${encodeURIComponent(from)}`
    );
    const addedBetweenResponse =
      await requestCourses<TestCourseListResponseBody>(
        BASE_URL_COURSE_PLATFORM_DELEGATED,
        adminAccessToken,
        `?findAll=true&orderBy[id]=desc&filters[createdAt][$between][]=${encodeURIComponent(firstCreatedAt)}&filters[createdAt][$between][]=${encodeURIComponent(to)}`
      );
    const addedSinceIds: number[] = [];
    for (const course of addedSinceResponse.body.result.items) {
      addedSinceIds.push(course.id);
    }
    const addedBetweenIds: number[] = [];
    for (const course of addedBetweenResponse.body.result.items) {
      addedBetweenIds.push(course.id);
    }
    expect(addedSinceResponse.status).toEqual(HttpStatus.OK);
    expect(addedSinceIds).toContain(createdCourse.id);
    expect(addedSinceIds).toEqual(expectedAddedSinceIds);
    expect(addedBetweenResponse.status).toEqual(HttpStatus.OK);
    expect(addedBetweenIds).toContain(createdCourse.id);
    expect(addedBetweenIds).toEqual(expectedAddedBetweenIds);
  });
  it('should save the lessons of the course created in the DB through the many-to-many relation', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?filters[name]=Test%20create%20course&include[]=lessons`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const createdCourse: TestCourseWithLessons = (await response.json()).result
      .items[0];
    const lessonIds: number[] = [];
    const lessons = createdCourse.lessons;
    for (const lesson of lessons) {
      lessonIds.push(lesson.id);
    }
    expect(lessonIds.sort((a, b) => a - b)).toEqual([7, 8]);
  });
  it('should write an audit log entry for the course created in the DB', async () => {
    const dataPostCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const createdCourse: TestCourse = (await dataPostCreate.json()).result
      .items[0];
    expect(createdCourse.name).toEqual('Test create course');
    const auditLogs = await findCourseAuditLogs(
      adminAccessToken,
      String(createdCourse.id),
      'create'
    );
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].entityName).toEqual('course');
    expect(auditLogs[0].dataAfter.id).toEqual(createdCourse.id);
    expect(auditLogs[0].dataAfter.name).toEqual(createdCourse.name);
    expect(auditLogs[0].dataAfter.courseTypeId).toEqual(
      createdCourse.courseTypeId
    );
  });
  it('should find all audit log entries without filters', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/entityAuditLogs?findAll=true`,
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
    expect(responseBody.result.items.length).toBeGreaterThan(0);
  });
  it('should throw an error when selecting a field that the audit log entries do not have', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/entityAuditLogs?findAll=true&select[]=action&select[]=notAColumn`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      'Method ClickHouseSelectQueryBuilder.select received an invalid field: entityAuditLog.notAColumn.'
    );
  });
  it('should throw an error when trying to write audit log entries through the API, since the domain service only allows reading them', async () => {
    const requests: TestRouteRequest[] = [
      {
        body: { data: [{ action: 'create' }] },
        method: HttpMethod.POST,
        methodName: 'bulkCreate',
        path: '/entityAuditLogs/bulk'
      },
      {
        body: { data: { action: 'create' } },
        method: HttpMethod.POST,
        methodName: 'create',
        path: '/entityAuditLogs'
      },
      {
        body: { data: { action: 'update' }, filters: { entityName: 'course' } },
        method: HttpMethod.PATCH.toUpperCase(),
        methodName: 'update',
        path: '/entityAuditLogs'
      },
      {
        body: { filters: { entityName: 'course' } },
        method: HttpMethod.DELETE.toUpperCase(),
        methodName: 'delete',
        path: '/entityAuditLogs'
      }
    ];
    for (const i in requests) {
      const { body, method, methodName, path } = requests[i];
      const response = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}${path}`,
        {
          body: JSON.stringify(body),
          headers: {
            authorization: `Bearer ${adminAccessToken}`,
            'content-type': 'application/json'
          },
          method
        }
      );
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
      const responseBody = await response.json();
      expect(responseBody.error).toContain(
        `Method ${methodName} not implemented`
      );
    }
  });
  it('should throw an error when attempting to create a course with a duplicate unique field', async () => {
    const dataPreCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreCreateBody = await dataPreCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            courseTypeId: 1,
            name: 'Test create course'
          }
        }),
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(400);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      "[RBDEntityService][ER_DUP_ENTRY]: Duplicate entry '1-Test create course' for key 'COURSES_UNIQUE_IDX_0'."
    );
    const dataPostCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostCreateBody = await dataPostCreate.json();
    expect(dataPostCreateBody.result.items.length).toEqual(
      dataPreCreateBody.result.items.length
    );
  });
  it('should create the new lessons of a course in the DB together with the course, and link them with its existing lessons', async () => {
    const { status } = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: {
            courseTypeId: 1,
            lessons: [{ id: 7 }, { lessonTypeId: 1, name: 'Test new lesson' }],
            name: 'Test create course with a new lesson'
          }
        },
        method: HttpMethod.POST,
        path: ''
      }
    );
    expect(status).toEqual(HttpStatus.CREATED);
    const newLessonIds = await findDBLessonIds('Test new lesson');
    expect(newLessonIds).toHaveLength(1);
    const { body } = await requestCourses<{
      result: { items: TestCourseWithLessons[] };
    }>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      `?filters[name]=${encodeURIComponent('Test create course with a new lesson')}&include[]=lessons`
    );
    const lessonIds: number[] = [];
    const lessons: TestCourseWithLessons['lessons'] =
      body.result.items[0].lessons;
    for (const lesson of lessons) {
      lessonIds.push(lesson.id);
    }
    expect(lessonIds.sort((a, b) => a - b)).toEqual([7, newLessonIds[0]]);
  });
  it('should not keep the new lessons of a course whose create fails in the DB', async () => {
    const { body, status } = await requestCoursesWithBody<{ error: string }>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: {
            courseTypeId: 1,
            lessons: [{ lessonTypeId: 1, name: 'Test rolled back lesson' }],
            name: 'Test create course'
          }
        },
        method: HttpMethod.POST,
        path: ''
      }
    );
    expect(status).toEqual(HttpStatus.BAD_REQUEST);
    expect(body.error).toEqual(
      "[RBDEntityService][ER_DUP_ENTRY]: Duplicate entry '1-Test create course' for key 'COURSES_UNIQUE_IDX_0'."
    );
    expect(await findDBLessonIds('Test rolled back lesson')).toEqual([]);
  });
  it('should fail to create a course in the cache directly because a non-generated PK has not been provided', async () => {
    const dataPreCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreCreateBody = await dataPreCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            courseTypeId: 2,
            name: 'Test create course 2'
          },
          dataServices: ['cache']
        }),
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(400);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[RedisEntityRepositoryServicecourse][Validation Error]: A value is required for generated PK column id when the generatePrimaryKeys is set to false or isArray is set to true.'
    );
    const dataPostCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostCreateBody = await dataPostCreate.json();
    expect(dataPostCreateBody.result.items.length).toEqual(0);
    expect(dataPostCreateBody.result.items.length).toEqual(
      dataPreCreateBody.result.items.length
    );
  });
  it('should create a course in the cache directly if all data has been provided correctly', async () => {
    const dataPreCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreCreateBody = await dataPreCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            id: 4,
            categoryId: 1,
            courseTypeId: 3,
            name: 'Cooking: A Day In Hell With Gordon Ramsey'
          },
          dataServices: ['cache']
        }),
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.CREATED);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.id).toEqual(4);
    expect(responseBody.result.courseTypeId).toEqual(3);
    expect(responseBody.result.name).toEqual(
      'Cooking: A Day In Hell With Gordon Ramsey'
    );
    const dataPostCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostCreateBody = await dataPostCreate.json();
    expect(dataPostCreateBody.result.items.length).toEqual(
      dataPreCreateBody.result.items.length + 1
    );
  });
  it('should throw an error when creating a course in the cache directly with the id of an existing one', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            id: 4,
            categoryId: 1,
            courseTypeId: 3,
            name: 'This will fail'
          },
          dataServices: ['cache']
        }),
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      '[RedisEntityRepositoryServicecourse][Unique Error]: An entry already exists for key 4.'
    );
  });
  it('should search for courses in the cache and create using db data because its not in the cache (runOnFirstServiceResultOnly=true, saveAdditionalResultsInFirstService enabled with useResultsForFirstServiceReturnData=true)', async () => {
    const dataPreCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreCreateBody = await dataPreCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&dataServices[]=main&' +
        'filters[id][]=1&filters[id][]=2&' +
        'individualSearch=false&' +
        'optionsOverridesByService[main][runOnNoFirstServiceResultOnly]=true&' +
        'saveAdditionalResultsInFirstService[serviceName]=main&' +
        'saveAdditionalResultsInFirstService[useResultsForFirstServiceReturnData]=true',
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
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(2);
    expect(responseBody.result.items[0].id).toEqual(1);
    expect(responseBody.result.items[1].id).toEqual(2);
    expect(responseBody).toHaveProperty('resultsByService');
    expect(responseBody.resultsByService).toHaveProperty('main');
    expect(responseBody.resultsByService.main).toHaveProperty('items');
    expect(responseBody.resultsByService.main.items).toHaveLength(2);
    expect(responseBody.resultsByService.main.items[0].id).toEqual(1);
    expect(responseBody.resultsByService.main.items[1].id).toEqual(2);
    // we expect only 2 new items to be created; we do the search with a 2nd request here on purpose,
    // because the previous request is explicitly filtered by id=[1,2], whereas this one has findAll=true;
    // this way, we also kinda test findAll on the redis service :)
    const responseCheck = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?dataServices[]=cache&findAll=true`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseCheckBody = await responseCheck.json();
    expect(responseCheckBody.result.items).toHaveLength(
      dataPreCreateBody.result.items.length + 2
    );
    expect(responseCheckBody.result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 1 }),
        expect.objectContaining({ id: 2 }),
        expect.objectContaining({ id: 4 })
      ])
    );
  });
  it('should throw an error when saving the DB counterparts of courses that are already in the cache (runOnFirstServiceResultOnly=false, saveAdditionalResultsInFirstService enabled with useResultsForFirstServiceReturnData=false, filterByFirstServiceResultFields set to id)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&dataServices[]=main&' +
        'findAll=true&' +
        'individualSearch=false&' +
        'optionsOverridesByService[main][filterByFirstServiceResultFields][id]=id&' +
        'optionsOverridesByService[main][orderBy][id]=desc&' +
        'optionsOverridesByService[main][runOnNoFirstServiceResultOnly]=false&' +
        'saveAdditionalResultsInFirstService[serviceName]=main&' +
        'saveAdditionalResultsInFirstService[useResultsForFirstServiceReturnData]=false',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      '[RedisEntityRepositoryServicecourse][Unique Error]: An entry already exists for key 4.'
    );
    const responseCheck = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?dataServices[]=cache&findAll=true`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseCheckBody = await responseCheck.json();
    expect(responseCheckBody.result.items).toHaveLength(3);
    expect(responseCheckBody.result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 1 }),
        expect.objectContaining({ id: 2 }),
        expect.objectContaining({ id: 4 })
      ])
    );
  });
  it('should search for courses in the cache and create using the db data all of the entries found in the DB that are not in the cache (runOnFirstServiceResultOnly=false, saveAdditionalResultsInFirstService enabled with useResultsForFirstServiceReturnData=false, filterByFirstServiceResultFields not set)', async () => {
    const dataPreCreate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreCreateBody = await dataPreCreate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&dataServices[]=main&' +
        'filters[id][]=1&filters[id][]=2&filters[id][]=3&filters[id][]=4&filters[id][]=6&' +
        'findAll=true&' +
        'individualSearch=false&' +
        'optionsOverridesByService[main][filters][id][$not][]=1&' +
        'optionsOverridesByService[main][filters][id][$not][]=2&' +
        'optionsOverridesByService[main][filters][id][$not][]=4&' +
        'optionsOverridesByService[main][orderBy][id]=desc&' +
        'optionsOverridesByService[main][runOnNoFirstServiceResultOnly]=false&' +
        'saveAdditionalResultsInFirstService[serviceName]=main&' +
        'saveAdditionalResultsInFirstService[useResultsForFirstServiceReturnData]=false',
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
    expect(responseBody.resultsByService.main.items).toHaveLength(2);
    expect(responseBody.resultsByService.main.items[0].id).toEqual(6);
    expect(responseBody.resultsByService.main.items[1].id).toEqual(3);
    const responseCheck = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?dataServices[]=cache&findAll=true`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const responseCheckBody = await responseCheck.json();
    expect(responseCheckBody.result.items).toHaveLength(
      dataPreCreateBody.result.items.length + 2
    );
    expect(responseCheckBody.result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 1 }),
        expect.objectContaining({ id: 2 }),
        expect.objectContaining({ id: 3 }),
        expect.objectContaining({ id: 4 }),
        expect.objectContaining({ id: 6 })
      ])
    );
  });
  it('should find courses in the cache with pagination and filters (page 1)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&' +
        'filters[id][]=1&filters[id][]=2&filters[id][]=3&filters[id][]=4&' +
        'individualSearch=true&' +
        'page=1&perPage=2',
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
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(2);
    expect(responseBody.result.more).toEqual(true);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    // check the properties of the returned items - should follow the order of the id filter
    const expectedIds = [1, 2];
    for (const i in expectedIds) {
      expect(responseBody.result.items[i].id).toEqual(expectedIds[i]);
    }
  });
  it('should find courses in the cache with pagination and filters (page 2)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&' +
        'filters[id][]=1&filters[id][]=2&filters[id][]=3&filters[id][]=4&' +
        'individualSearch=true&' +
        'page=2&perPage=2',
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
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(2);
    expect(responseBody.result.perPage).toEqual(2);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items.length).toEqual(2);
    // check the properties of the returned items - should follow the order of the id filter
    const expectedIds = [3, 4];
    for (const i in expectedIds) {
      expect(responseBody.result.items[i].id).toEqual(expectedIds[i]);
    }
  });
  it('should find courses in the cache with filters - primary key + non-primary-key field', async () => {
    const idsQuery =
      'filters[id][]=1&filters[id][]=2&filters[id][]=3&filters[id][]=4&';
    const dataPreSearch = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&' +
        idsQuery +
        'individualSearch=true&' +
        'page=1&perPage=4',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreSearchBody = await dataPreSearch.json();
    const preItems: TestCourse[] = dataPreSearchBody.result.items;
    expect(preItems).toHaveLength(4);
    const { courseTypeId } = preItems[0];
    const expectedIds: number[] = [];
    for (const i in preItems) {
      const item = preItems[i];
      if (item.courseTypeId === courseTypeId) {
        expectedIds.push(item.id);
      }
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&' +
        idsQuery +
        `filters[courseTypeId]=${courseTypeId}&` +
        'individualSearch=true&' +
        'page=1&perPage=4',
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
    // check the basic properties of the request
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result.page).toEqual(1);
    expect(responseBody.result.perPage).toEqual(4);
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(expectedIds.length);
    // check the properties of the returned items - should follow the order of the id filter
    for (const i in expectedIds) {
      const item = responseBody.result.items[i];
      expect(item.id).toEqual(expectedIds[i]);
      expect(item.courseTypeId).toEqual(courseTypeId);
    }
  });
  it('should find courses in the cache and the DB, with additional filters for the DB in optionsOverridesByService', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&dataServices[]=main&' +
        'filters[id][]=1&filters[id][]=2&filters[id][]=3&filters[id][]=4&' +
        'findAll=true&' +
        'individualSearch=false&' +
        'optionsOverridesByService[main][filters][courseTypeId]=1&' +
        'optionsOverridesByService[main][orderBy][id]=desc&' +
        'optionsOverridesByService[main][runOnNoFirstServiceResultOnly]=false',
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
    // the cache only gets the base filters
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('items');
    const cacheItems: TestCourse[] = responseBody.result.items;
    expect(cacheItems).toHaveLength(4);
    const expectedCacheIds = new Map<number, boolean>([
      [1, true],
      [2, true],
      [3, true],
      [4, true]
    ]);
    for (const i in cacheItems) {
      expect(expectedCacheIds.has(cacheItems[i].id)).toEqual(true);
    }
    // the DB gets the base filters AND the override filters
    expect(responseBody).toHaveProperty('resultsByService');
    expect(responseBody.resultsByService).toHaveProperty('main');
    expect(responseBody.resultsByService.main).toHaveProperty('items');
    expect(responseBody.resultsByService.main.items).toHaveLength(2);
    const expectedMainIds = [2, 1];
    for (const i in expectedMainIds) {
      expect(responseBody.resultsByService.main.items[i].id).toEqual(
        expectedMainIds[i]
      );
    }
  });
  it('should find courses in the cache and the DB, with an additional top-level $or filter for the DB in optionsOverridesByService', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&dataServices[]=main&' +
        'filters[id][]=1&filters[id][]=2&filters[id][]=3&filters[id][]=4&' +
        'findAll=true&' +
        'individualSearch=false&' +
        'optionsOverridesByService[main][filters][$or][0][courseTypeId]=2&' +
        'optionsOverridesByService[main][filters][$or][1][id]=1&' +
        'optionsOverridesByService[main][orderBy][id]=desc&' +
        'optionsOverridesByService[main][runOnNoFirstServiceResultOnly]=false',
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
    // the cache only gets the base filters
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('items');
    const cacheItems: TestCourse[] = responseBody.result.items;
    expect(cacheItems).toHaveLength(4);
    const expectedCacheIds = new Map<number, boolean>([
      [1, true],
      [2, true],
      [3, true],
      [4, true]
    ]);
    for (const i in cacheItems) {
      expect(expectedCacheIds.has(cacheItems[i].id)).toEqual(true);
    }
    // the DB gets id in (1, 2, 3, 4) AND (courseTypeId = 2 OR id = 1)
    expect(responseBody).toHaveProperty('resultsByService');
    expect(responseBody.resultsByService).toHaveProperty('main');
    expect(responseBody.resultsByService.main).toHaveProperty('items');
    expect(responseBody.resultsByService.main.items).toHaveLength(2);
    const expectedMainIds = [3, 1];
    for (const i in expectedMainIds) {
      expect(responseBody.resultsByService.main.items[i].id).toEqual(
        expectedMainIds[i]
      );
    }
  });
  it('should find courses in the cache with findAll, sorted by multiple fields (ties in the first one)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&findAll=true&' +
        'orderBy[courseTypeId]=asc&orderBy[id]=desc',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const items: TestCourse[] = (await response.json()).result.items;
    expect(items.length).toBeGreaterThan(2);
    const expectedItems = [...items];
    expectedItems.sort((a, b) => {
      if (a.courseTypeId !== b.courseTypeId) {
        return a.courseTypeId - b.courseTypeId;
      }
      return b.id - a.id;
    });
    expect(items).toEqual(expectedItems);
  });
  it('should find courses in the cache with findAll, sorted in descending order, with the direction in upper case', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&findAll=true&orderBy[id]=DESC',
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const items: TestCourse[] = (await response.json()).result.items;
    expect(items.length).toBeGreaterThan(2);
    for (let i = 1; i < items.length; i++) {
      expect(items[i - 1].id).toBeGreaterThan(items[i].id);
    }
  });
  it('should find courses in the cache with pagination and a non-primary key filter (wildcard search)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cache&' +
        'filters[courseTypeId]=1&' +
        'individualSearch=false&' +
        'page=1&perPage=1',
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
    // courses 1 and 2 have courseTypeId 1, so there is more than one page
    expect(responseBody.result.perPage).toEqual(1);
    expect(responseBody.result.more).toEqual(true);
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].courseTypeId).toEqual(1);
  });
  definePaginationTests('cache');
  it('should find no courses in the DB and skip the cache, since its filters come from the DB results (filterByFirstServiceResultFields)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=main&dataServices[]=cache&' +
        'filters[id]=999999&' +
        'findAll=true&' +
        'optionsOverridesByService[cache][filterByFirstServiceResultFields][id]=id&' +
        'optionsOverridesByService[cache][runOnNoFirstServiceResultOnly]=false',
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
    expect(responseBody.result.items).toEqual([]);
    expect(responseBody).not.toHaveProperty('resultsByService.cache');
  });
  it("should find courses in the DB and the cache with the cache's own filters, when the DB results don't have the source field (filterByFirstServiceResultFields)", async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=main&dataServices[]=cache&' +
        'filters[id]=1&' +
        'findAll=true&' +
        'optionsOverridesByService[cache][filterByFirstServiceResultFields][nonExistentField]=id&' +
        'optionsOverridesByService[cache][runOnNoFirstServiceResultOnly]=false',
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
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(1);
    expect(responseBody.resultsByService.cache.items).toHaveLength(1);
    expect(responseBody.resultsByService.cache.items[0].id).toEqual(1);
  });
  // this has to run first in the hashmap cache, since the increment key of its generated id doesn't exist yet
  it('should bulk create a course with a generated id in the hashmap cache', async () => {
    const createResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses/bulk`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: [{ courseTypeId: 1, name: 'Test bulk create hashmap course' }],
          dataServices: ['cacheHashmap']
        }),
        method: HttpMethod.POST
      }
    );
    expect(createResponse.status).toEqual(HttpStatus.CREATED);
    const createResponseBody = await createResponse.json();
    expect(createResponseBody.result).toHaveLength(1);
    expect(createResponseBody.result[0].id).toEqual(1);
  });
  it('should create a course in the hashmap cache with an id sent as a string', async () => {
    const createResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            id: '50',
            courseTypeId: 1,
            name: 'Test create hashmap course with a string id'
          },
          dataServices: ['cacheHashmap']
        }),
        method: HttpMethod.POST
      }
    );
    expect(createResponse.status).toEqual(HttpStatus.CREATED);
  });
  it('should throw validation errors when creating courses in the hashmap cache with invalid data or fields that are not columns', async () => {
    const invalidCourses = [
      {
        data: {
          courseType: 'Free',
          courseTypeId: 1,
          id: 5,
          name: 'Test course'
        },
        expectedError: 'courseType'
      },
      {
        data: { courseTypeId: 1, id: 5 },
        expectedError: 'The name of the course is required.'
      },
      {
        data: { categoryId: 1, courseTypeId: 1, id: 5, name: 'Test course' },
        expectedError: "The properties categoryId aren't columns of the schema."
      }
    ];
    for (const i in invalidCourses) {
      const { data, expectedError } = invalidCourses[i];
      const response = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
        {
          headers: {
            authorization: `Bearer ${adminAccessToken}`,
            'content-type': 'application/json'
          },
          body: JSON.stringify({ data, dataServices: ['cacheHashmap'] }),
          method: HttpMethod.POST
        }
      );
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
      const responseBody = await response.json();
      expect(responseBody.error).toContain('[Validation Error]');
      expect(responseBody.error).toContain(expectedError);
    }
  });
  it('should create a course with its course type in the hashmap cache', async () => {
    const createResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            courseType: { id: 1, name: 'Free' },
            courseTypeId: 1,
            id: 5,
            name: 'Test create hashmap course with a course type'
          },
          dataServices: ['cacheHashmap']
        }),
        method: HttpMethod.POST
      }
    );
    expect(createResponse.status).toEqual(HttpStatus.CREATED);
    const createResponseBody = await createResponse.json();
    expect(createResponseBody.result.courseType).toEqual({
      id: 1,
      name: 'Free'
    });
  });
  it('should create a course in the hashmap cache directly', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            id: 4,
            courseTypeId: 3,
            name: 'Cooking: A Day In Hell With Gordon Ramsey'
          },
          dataServices: ['cacheHashmap']
        }),
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.CREATED);
    const responseBody = await response.json();
    expect(responseBody.result.id).toEqual(4);
    expect(responseBody.result.courseTypeId).toEqual(3);
  });
  it('should find courses in the hashmap cache with findAll (wildcard search)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?dataServices[]=cacheHashmap&findAll=true&individualSearch=false`,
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
    const itemsById: Record<string, TestCourse> = {};
    const items: TestCourse[] = responseBody.result.items;
    for (const item of items) {
      itemsById[item.id] = item;
    }
    expect(Object.keys(itemsById)).toEqual(['1', '4', '5', '50']);
    expect(itemsById[4].name).toEqual(
      'Cooking: A Day In Hell With Gordon Ramsey'
    );
  });
  it('should find courses in the hashmap cache with findAll (individual search by id)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?dataServices[]=cacheHashmap&findAll=true&individualSearch=true&filters[id]=4`,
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
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(4);
  });
  it('should find courses in the hashmap cache with pagination and a non-primary key filter (wildcard search)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?` +
        'dataServices[]=cacheHashmap&' +
        'filters[courseTypeId]=3&' +
        'individualSearch=false&' +
        'page=1&perPage=10',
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
    expect(responseBody.result.more).toEqual(false);
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(4);
  });
  definePaginationTests('cacheHashmap');
  // only here, since spec 04 expects the next generated id in the cache module to follow its highest id
  it('should delete the pagination test courses', async () => {
    const { body, status } = await requestCoursesWithBody<{
      result: { count: number };
    }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
      body: {
        dataServices: ['cacheHashmap'],
        filters: { id: PAGINATION_COURSE_IDS }
      },
      method: HttpMethod.DELETE,
      path: ''
    });
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result.count).toEqual(PAGINATION_COURSE_IDS.length);
    const findResult = await findCoursesPage(
      adminAccessToken,
      'cacheHashmap',
      `findAll=true&individualSearch=false&${PAGINATION_COURSE_NAME_FILTER_QUERY}`
    );
    expect(findResult.items).toEqual([]);
  });
  it('should create tournaments with json rules and jsonb categories in the Postgres DB, and return the rules in the key order that they were sent in', async () => {
    const createdIds: number[] = [];
    for (const tournament of tournaments) {
      const response = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments`,
        {
          body: JSON.stringify({ data: tournament }),
          headers: {
            authorization: `Bearer ${adminAccessToken}`,
            'content-type': 'application/json'
          },
          method: HttpMethod.POST
        }
      );
      expect(response.status).toEqual(HttpStatus.CREATED);
      const { result } = await response.json();
      expect(result).toMatchObject(tournament);
      createdIds.push(result.id);
    }
    [chessOpenTournamentId, goMastersTournamentId, chessBlitzTournamentId] =
      createdIds;
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments/item/${chessOpenTournamentId}`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const { result }: { result: TestTournament } = await response.json();
    expect(result).toMatchObject(tournaments[0]);
    expect(Object.keys(result.rules)).toEqual(['rounds', 'draw', 'win']);
  });
  it('should throw a unique error when creating a tournament whose name differs from an existing one only in case', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments`,
      {
        body: JSON.stringify({
          data: {
            ...tournaments[0],
            name: 'chess open',
            startsAt: '2027-03-02T10:00:00.000Z'
          }
        }),
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      'tournaments: lower(name::text) needs to be unique.'
    );
  });
  it('should throw a unique error when creating a tournament with a repeated category, or one that shares a category and the start time with an active tournament', async () => {
    const newTournaments = [
      {
        ...tournaments[1],
        categories: ['go', 'go'],
        name: 'Go Doubles'
      },
      {
        ...tournaments[0],
        categories: ['online'],
        name: 'Online Open'
      }
    ];
    for (const newTournament of newTournaments) {
      const response = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments`,
        {
          body: JSON.stringify({ data: newTournament }),
          headers: {
            authorization: `Bearer ${adminAccessToken}`,
            'content-type': 'application/json'
          },
          method: HttpMethod.POST
        }
      );
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
      const responseBody = await response.json();
      expect(responseBody.error).toEqual(
        'tournaments: a column value you have provided needs to be unique.'
      );
    }
  });
  it('should find the online tournaments and the ones that are not online through their jsonb categories', async () => {
    const containsResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments?filters[categories][$contains]=online&findAll=true`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(containsResponse.status).toEqual(HttpStatus.OK);
    const containsBody = await containsResponse.json();
    expect(containsBody.result.items).toEqual([
      expect.objectContaining({ id: chessOpenTournamentId })
    ]);
    const notContainsResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments?filters[categories][$not][$contains]=online&findAll=true&orderBy[id]=asc`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(notContainsResponse.status).toEqual(HttpStatus.OK);
    const notContainsBody = await notContainsResponse.json();
    expect(notContainsBody.result.items).toEqual([
      expect.objectContaining({ id: goMastersTournamentId }),
      expect.objectContaining({ id: chessBlitzTournamentId })
    ]);
  });
  it('should find the tournaments whose name contains a text in any letter case with ilike', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments?filters[name][$ilike]=${encodeURIComponent('%CHESS%')}&findAll=true&orderBy[id]=asc`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.items).toEqual([
      expect.objectContaining({ id: chessOpenTournamentId }),
      expect.objectContaining({ id: chessBlitzTournamentId })
    ]);
  });
  it('should throw an error when filtering the json rules of the tournaments with contains, which Postgres supports only for jsonb', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments?filters[rules][$contains]=win&findAll=true`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.INTERNAL_SERVER_ERROR);
  });
  it('should create the nested container of a user with the first tournament that the user joins', async () => {
    const { body, status } = await requestUserTournamentsProgress<{
      result: TestUserTournamentProgress;
    }>(adminAccessToken, {
      body: {
        data: { progress: 0, tournamentId: chessOpenTournamentId, userId }
      },
      method: HttpMethod.POST,
      path: ''
    });
    const chessOpenProgress = {
      progress: 0,
      status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
      tournamentId: chessOpenTournamentId,
      userId
    };
    expect(status).toEqual(HttpStatus.CREATED);
    expect(body.result).toEqual(chessOpenProgress);
    expect(await getStoredUserTournamentsProgress(client, userId)).toEqual({
      tournaments: { data: [chessOpenProgress] }
    });
  });
  it('should add a tournament that a user joins next to the other tournaments of the user, with the TTL of the entity', async () => {
    const { status } = await requestUserTournamentsProgress(adminAccessToken, {
      body: {
        data: { progress: 40, tournamentId: goMastersTournamentId, userId }
      },
      method: HttpMethod.POST,
      path: ''
    });
    expect(status).toEqual(HttpStatus.CREATED);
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
  it('should count the tournaments that all users joined when the count has findAll instead of filters', async () => {
    const countResponse = await requestUserTournamentsProgress<{
      result: number;
    }>(adminAccessToken, {
      method: HttpMethod.GET,
      path: '/count?findAll=true'
    });
    const findResponse = await requestUserTournamentsProgress<{
      result: { items: TestUserTournamentProgress[] };
    }>(adminAccessToken, {
      method: HttpMethod.GET,
      path: '?findAll=true&individualSearch=false'
    });
    expect(countResponse.status).toEqual(HttpStatus.OK);
    expect(findResponse.status).toEqual(HttpStatus.OK);
    expect(countResponse.body.result).toEqual(
      findResponse.body.result.items.length
    );
    expect(countResponse.body.result).toBeGreaterThanOrEqual(2);
  });
  it('should throw a unique error when a user joins a tournament that the user already joined', async () => {
    const { body, status } = await requestUserTournamentsProgress<{
      error: string;
    }>(adminAccessToken, {
      body: {
        data: { progress: 10, tournamentId: chessOpenTournamentId, userId }
      },
      method: HttpMethod.POST,
      path: ''
    });
    expect(status).toEqual(HttpStatus.BAD_REQUEST);
    expect(body.error).toEqual(
      '[RedisEntityRepositoryServiceuserTournamentsProgress][Unique Error]: An inner item with the same inner primary keys already exists at tournaments.data.'
    );
  });
  it('should throw an error when a user joins a tournament that does not exist', async () => {
    const { body, status } = await requestUserTournamentsProgress<{
      error: string;
    }>(adminAccessToken, {
      body: { data: { progress: 0, tournamentId: 999999, userId: newUserId } },
      method: HttpMethod.POST,
      path: ''
    });
    expect(status).toEqual(HttpStatus.BAD_REQUEST);
    expect(body.error).toEqual("The tournament 999999 doesn't exist.");
    expect(await getStoredUserTournamentsProgress(client, newUserId)).toEqual(
      null
    );
  });
  it('should throw a bad request error when a user joins without a tournament, since the tournament count has no filter', async () => {
    const { body, status } = await requestUserTournamentsProgress<{
      error: string;
    }>(adminAccessToken, {
      body: { data: { progress: 0, userId: newUserId } },
      method: HttpMethod.POST,
      path: ''
    });
    expect(status).toEqual(HttpStatus.BAD_REQUEST);
    expect(body.error).toEqual(
      'At least one filter field for counting is required.'
    );
    expect(await getStoredUserTournamentsProgress(client, newUserId)).toEqual(
      null
    );
  });
  it('should find the tournaments that a user joined, and no tournaments for a user who joined none', async () => {
    const headers = { authorization: `Bearer ${adminAccessToken}` };
    const joinedResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments/joined?filters[userId]=${userId}`,
      { headers }
    );
    expect(joinedResponse.status).toEqual(HttpStatus.OK);
    const joinedBody: {
      result: { items: TestTournament[]; totalCount: number };
    } = await joinedResponse.json();
    expect(joinedBody.result.totalCount).toEqual(2);
    expect(joinedBody.result.items).toHaveLength(2);
    expect(joinedBody.result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: chessOpenTournamentId }),
        expect.objectContaining({ id: goMastersTournamentId })
      ])
    );
    const noneJoinedResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments/joined?filters[userId]=${newUserId}`,
      { headers }
    );
    expect(noneJoinedResponse.status).toEqual(HttpStatus.OK);
    const noneJoinedBody: {
      result: { items: TestTournament[]; more: boolean; totalCount: number };
    } = await noneJoinedResponse.json();
    expect(noneJoinedBody.result).toMatchObject({
      items: [],
      more: false,
      totalCount: 0
    });
  });
  it('should find only the joined tournament that an administrator filters by, next to the user', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments/joined?filters[userId]=${userId}&filters[tournamentId]=${chessOpenTournamentId}`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const body: {
      result: { items: TestTournament[]; totalCount: number };
    } = await response.json();
    expect(body.result.totalCount).toEqual(1);
    expect(body.result.items).toEqual([
      expect.objectContaining({ id: chessOpenTournamentId })
    ]);
  });
  it('should return an error with status 400 when an administrator asks for the joined tournaments without a user', async () => {
    const queries = ['', `?filters[tournamentId]=${chessOpenTournamentId}`];
    for (const query of queries) {
      const response = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments/joined${query}`,
        { headers: { authorization: `Bearer ${adminAccessToken}` } }
      );
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
      expect(await response.json()).not.toHaveProperty('result');
    }
  });
  it('should throw an error when the nested object container path of a stored value has no single array to add the progress to', async () => {
    for (const invalidContainerCase of invalidContainerCases) {
      const { error, storedValue } = invalidContainerCase;
      const caseUserId = invalidContainerCase.userId;
      await setStoredUserTournamentsProgress(client, caseUserId, storedValue);
      const { body, status } = await requestUserTournamentsProgress<{
        error: string;
      }>(adminAccessToken, {
        body: {
          data: {
            progress: 0,
            tournamentId: chessOpenTournamentId,
            userId: caseUserId
          }
        },
        method: HttpMethod.POST,
        path: ''
      });
      expect(status).toEqual(HttpStatus.BAD_REQUEST);
      expect(body.error).toEqual(error);
      expect(
        await getStoredUserTournamentsProgress(client, caseUserId)
      ).toEqual(storedValue);
    }
  });
  it('should return a stored value that has no nested object container as it is when finding the progress of its user', async () => {
    await setStoredUserTournamentsProgress(
      client,
      primitiveProgressUserId,
      'none'
    );
    const { body, status } = await requestUserTournamentsProgress<{
      result: { items: unknown[] };
    }>(adminAccessToken, {
      method: HttpMethod.GET,
      path: `?filters[userId]=${primitiveProgressUserId}`
    });
    await deleteStoredUserTournamentsProgress(client, [
      primitiveProgressUserId
    ]);
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result.items).toEqual(['none']);
  });
  it('should throw an error when an administrator creates a progress without the user id', async () => {
    const { body, status } = await requestUserTournamentsProgress<{
      error: string;
    }>(adminAccessToken, {
      body: { data: { progress: 0, tournamentId: chessOpenTournamentId } },
      method: HttpMethod.POST,
      path: ''
    });
    expect(status).toEqual(HttpStatus.BAD_REQUEST);
    expect(body.error).toEqual(
      '[RedisEntityRepositoryServiceuserTournamentsProgress][Validation Error]: A value is required for non-generated PK column userId'
    );
  });
  it('should throw an error when the hashmap store rejects the write of a progress', async () => {
    const backupKey = `${Constants.DATA_CACHE_HASHMAP_STORE_KEY}-backup`;
    // the rename keeps the TTLs of the hash fields, which the later cases check
    await client.rename(Constants.DATA_CACHE_HASHMAP_STORE_KEY, backupKey);
    await client.set(Constants.DATA_CACHE_HASHMAP_STORE_KEY, 'notAHashmap');
    const { status } = await requestUserTournamentsProgress(adminAccessToken, {
      body: {
        data: { progress: 0, tournamentId: chessBlitzTournamentId, userId }
      },
      method: HttpMethod.POST,
      path: ''
    });
    await client.rename(backupKey, Constants.DATA_CACHE_HASHMAP_STORE_KEY);
    expect(status).toBeGreaterThanOrEqual(HttpStatus.BAD_REQUEST);
  });
  it('should create courses one by one in the Redis cluster and sentinel modules', async () => {
    for (const moduleCase of REDIS_TOPOLOGY_MODULE_CASES) {
      const { dataServiceName } = moduleCase;
      for (const id of REDIS_TOPOLOGY_COURSE_IDS) {
        const { body, status } = await requestCoursesWithBody<{
          result: TestCourse;
        }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
          body: {
            data: {
              courseTypeId: id % 2 === 1 ? 1 : 2,
              id,
              name: `Course ${id}`
            },
            dataServices: [dataServiceName]
          },
          method: HttpMethod.POST,
          path: ''
        });
        expect(status).toEqual(HttpStatus.CREATED);
        expect(body.result.id).toEqual(id);
      }
    }
  });
  it('should find a course by its primary key, and nothing for a missing one, in the Redis cluster and sentinel modules', async () => {
    for (const moduleCase of REDIS_TOPOLOGY_MODULE_CASES) {
      const { dataServiceName } = moduleCase;
      expect(
        await findCourse(adminAccessToken, dataServiceName, 1003)
      ).toMatchObject({ id: 1003, name: 'Course 1003' });
      expect(
        await findCourse(adminAccessToken, dataServiceName, 999)
      ).toBeNull();
    }
  });
  it('should page through an individual search in the order of the id filter in the Redis cluster and sentinel modules', async () => {
    const idsQuery =
      'filters[id][]=1001&filters[id][]=1002&filters[id][]=1003&filters[id][]=1004&filters[id][]=1005&filters[id][]=1006&filters[id][]=1007';
    const expectedPages = [
      { ids: [1001, 1002, 1003], more: true },
      { ids: [1004, 1005, 1006], more: true },
      { ids: [1007], more: false }
    ];
    for (const moduleCase of REDIS_TOPOLOGY_MODULE_CASES) {
      const { dataServiceName } = moduleCase;
      for (let i = 0; i < expectedPages.length; i++) {
        const { ids, more } = expectedPages[i];
        const result = await findCoursesPage(
          adminAccessToken,
          dataServiceName,
          `individualSearch=true&${idsQuery}&page=${i + 1}&perPage=3`
        );
        expect(getCourseIds(result.items)).toEqual(ids);
        expect(result.more).toEqual(more);
        expect(result.totalCount).toEqual(7);
      }
    }
  });
  it('should page through a wildcard search and find the same courses as findAll in the Redis cluster and sentinel modules', async () => {
    const expectedIds = [1001, 1003, 1005, 1007, 1009, 1011];
    const filtersQuery = 'filters[courseTypeId]=1&individualSearch=false';
    for (const moduleCase of REDIS_TOPOLOGY_MODULE_CASES) {
      const { dataServiceName } = moduleCase;
      const pagedItems: TestCourse[] = [];
      let page = 1;
      let more = true;
      while (more) {
        const result = await findCoursesPage(
          adminAccessToken,
          dataServiceName,
          `${filtersQuery}&page=${page}&perPage=4`
        );
        pagedItems.push(...result.items);
        expect(result.totalCount).toEqual(6);
        more = result.more;
        page++;
        expect(page).toBeLessThan(10);
      }
      const { body } = await requestCourses<TestCourseListResponseBody>(
        BASE_URL_COURSE_PLATFORM_DELEGATED,
        adminAccessToken,
        `?dataServices[]=${dataServiceName}&findAll=true&${filtersQuery}`
      );
      expect(getCourseIds(pagedItems, true)).toEqual(expectedIds);
      expect(getCourseIds(body.result.items, true)).toEqual(expectedIds);
    }
  });
  it('should find all courses with findAll in the Redis cluster and sentinel modules', async () => {
    for (const moduleCase of REDIS_TOPOLOGY_MODULE_CASES) {
      const { dataServiceName } = moduleCase;
      expect(await findAllCourseIds(adminAccessToken, dataServiceName)).toEqual(
        REDIS_TOPOLOGY_COURSE_IDS
      );
    }
  });
  it('should read the courses written to the primary from the replica', async () => {
    await sentinelClient.call('WAIT', 1, 1000);
    const primaryIds = await findAllCourseIds(
      adminAccessToken,
      'cacheSentinel'
    );
    expect(primaryIds.length).toBeGreaterThan(0);
    expect(
      await findAllCourseIds(adminAccessToken, 'cacheSentinelReplica')
    ).toEqual(primaryIds);
    expect(
      await findCourse(adminAccessToken, 'cacheSentinelReplica', 1005)
    ).toMatchObject({ name: 'Course 1005' });
  });
  it('should reject a create through the replica', async () => {
    const primaryIdsBefore = await findAllCourseIds(
      adminAccessToken,
      'cacheSentinel'
    );
    const { status } = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: { courseTypeId: 1, id: 1500, name: 'Replica course' },
          dataServices: ['cacheSentinelReplica']
        },
        method: HttpMethod.POST,
        path: ''
      }
    );
    expect(status).toBeGreaterThanOrEqual(HttpStatus.BAD_REQUEST);
    expect(await findAllCourseIds(adminAccessToken, 'cacheSentinel')).toEqual(
      primaryIdsBefore
    );
  });
  it('should find only the courses that were added after a given date, with a $gte filter on createdAt', async () => {
    const allCoursesResponse = await requestCourses<TestCourseListResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      '?findAll=true'
    );
    expect(allCoursesResponse.status).toEqual(HttpStatus.OK);
    const allCourses = allCoursesResponse.body.result.items;
    let latestCreatedAt = 0;
    for (const course of allCourses) {
      const createdAt = new Date(course.createdAt!).valueOf();
      if (createdAt > latestCreatedAt) {
        latestCreatedAt = createdAt;
      }
    }
    const expectedIds: number[] = [];
    for (const course of allCourses) {
      if (new Date(course.createdAt!).valueOf() >= latestCreatedAt) {
        expectedIds.push(course.id);
      }
    }
    expect(expectedIds.length).toBeLessThan(allCourses.length);
    const from = new Date(latestCreatedAt).toISOString();
    const { body, status } = await requestCourses<TestCourseListResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      `?findAll=true&filters[createdAt][$gte]=${encodeURIComponent(from)}`
    );
    expect(status).toEqual(HttpStatus.OK);
    expect(getCourseIds(body.result.items, true)).toEqual(
      expectedIds.sort((a, b) => a - b)
    );
  });
  it('should find only the courses that were added between two dates, with a $between filter on createdAt', async () => {
    const allCoursesResponse = await requestCourses<TestCourseListResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      '?findAll=true'
    );
    expect(allCoursesResponse.status).toEqual(HttpStatus.OK);
    const allCourses = allCoursesResponse.body.result.items;
    let earliestCreatedAt = Number.MAX_SAFE_INTEGER;
    for (const course of allCourses) {
      const createdAt = new Date(course.createdAt!).valueOf();
      if (createdAt < earliestCreatedAt) {
        earliestCreatedAt = createdAt;
      }
    }
    const expectedIds: number[] = [];
    for (const course of allCourses) {
      if (new Date(course.createdAt!).valueOf() === earliestCreatedAt) {
        expectedIds.push(course.id);
      }
    }
    expect(expectedIds.length).toBeLessThan(allCourses.length);
    const from = new Date(earliestCreatedAt).toISOString();
    // the DB keeps microseconds, which the returned dates leave out
    const to = new Date(earliestCreatedAt + 1).toISOString();
    const { body, status } = await requestCourses<TestCourseListResponseBody>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      `?findAll=true&filters[createdAt][$between][]=${encodeURIComponent(from)}&filters[createdAt][$between][]=${encodeURIComponent(to)}`
    );
    expect(status).toEqual(HttpStatus.OK);
    expect(getCourseIds(body.result.items, true)).toEqual(
      expectedIds.sort((a, b) => a - b)
    );
  });
  it('should create the ratings of two students for a course, find and count them, count all ratings without filters, and throw a bad request error when the only count filter is misspelled', async () => {
    const adminUserId = (
      await findUserByEmail(adminAccessToken, 'admin@node-c.com')
    ).id;
    const user1Id = (
      await findUserByEmail(adminAccessToken, 'user1@node-c.com')
    ).id;
    const ratingsData = [
      { courseId: 2, rating: 4, userId: adminUserId },
      { courseId: 2, rating: 2, userId: user1Id }
    ];
    const createStatuses: number[] = [];
    for (const ratingData of ratingsData) {
      const createResponse = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseRatings`,
        {
          body: JSON.stringify({ data: ratingData }),
          headers: {
            authorization: `Bearer ${adminAccessToken}`,
            'content-type': 'application/json'
          },
          method: HttpMethod.POST
        }
      );
      createStatuses.push(createResponse.status);
    }
    const findResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseRatings?filters[courseId]=2`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    const findBody: { result: { items: TestCourseRating[] } } =
      await findResponse.json();
    const countResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseRatings/count?filters[courseId]=2`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    const findAllCountResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseRatings/count?findAll=true`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    const misspelledCountResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseRatings/count?filters[courseIdd]=2`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(createStatuses).toEqual([HttpStatus.CREATED, HttpStatus.CREATED]);
    expect(findResponse.status).toEqual(HttpStatus.OK);
    expect(findBody.result.items).toHaveLength(2);
    expect(findBody.result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining(ratingsData[0]),
        expect.objectContaining(ratingsData[1])
      ])
    );
    expect(countResponse.status).toEqual(HttpStatus.OK);
    expect(await countResponse.json()).toEqual({ result: 2 });
    expect(findAllCountResponse.status).toEqual(HttpStatus.OK);
    expect(await findAllCountResponse.json()).toEqual({ result: 2 });
    expect(misspelledCountResponse.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(await misspelledCountResponse.json()).not.toHaveProperty('result');
  });
});
