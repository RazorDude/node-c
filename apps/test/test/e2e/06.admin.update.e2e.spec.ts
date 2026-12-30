/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { type Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DataCacheHashmapUserTournamentsProgressStatus } from '../../src/data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.definitions.js';

import {
  TestCourse,
  TestCourseRating,
  TestCourseWithLessons,
  TestEntityAuditLog,
  TestTokenType,
  TestTournament,
  TestUserLoginLog,
  TestUserLoginStatistics,
  TestUserTournamentProgress,
  TestUserWithRoles
} from './common/e2e.common.definitions.js';
import {
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  REDIS_TOPOLOGY_MODULE_CASES,
  connectToCacheAuth,
  connectToCacheHashmap,
  decodeTokenPayload,
  deleteStoredUserTournamentsProgress,
  findCourse,
  findCourseAuditLogs,
  findTournamentId,
  findUserByEmail,
  getStoredUserTournamentsProgress,
  loginUser,
  readEndToEndTestsEnv,
  requestCourses,
  requestCoursesWithBody,
  requestUserTournamentsProgress,
  signStoredTestToken,
  wait
} from './common/e2e.common.js';

async function findAssignedRoleIds(
  accessToken: string,
  userId: number
): Promise<number[]> {
  const usersResponse = await fetch(
    `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users?filters[id]=${userId}&include[]=assignedRoles`,
    {
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json'
      },
      method: HttpMethod.GET
    }
  );
  const [userWithRoles]: TestUserWithRoles[] = (await usersResponse.json())
    .result.items;
  const roleIds: number[] = [];
  const assignedRoles = userWithRoles.assignedRoles;
  for (const assignedRole of assignedRoles) {
    roleIds.push(assignedRole.id);
  }
  return roleIds.sort((a, b) => a - b);
}

async function findCoursesWithLessons(
  accessToken: string,
  query: string
): Promise<{ courses: TestCourseWithLessons[]; lessonIds: number[][] }> {
  const { body, status } = await requestCourses<{
    result: { items: TestCourseWithLessons[] };
  }>(
    BASE_URL_COURSE_PLATFORM_DELEGATED,
    accessToken,
    `?findAll=true&orderBy[id]=asc&include[]=lessons&${query}`
  );
  expect(status).toEqual(HttpStatus.OK);
  const courses = body.result.items;
  const lessonIds: number[][] = [];
  for (const course of courses) {
    const courseLessonIds: number[] = [];
    const lessons = course.lessons;
    for (const lesson of lessons) {
      courseLessonIds.push(lesson.id);
    }
    lessonIds.push(courseLessonIds.sort((a, b) => a - b));
  }
  return { courses, lessonIds };
}

function formatClickHouseDatetime(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

describe('NodeC.Apps.Test.CoursePlatformDelegated - admin - update', () => {
  const moveUserId = 999928;
  const userId = 999921;
  let adminAccessToken = '';
  let client: Redis;
  beforeAll(async () => {
    adminAccessToken = await loginUser('admin@node-c.com', 'AdminPassword');
    client = await connectToCacheHashmap();
  });
  afterAll(async () => {
    await deleteStoredUserTournamentsProgress(client, [moveUserId]);
    client.disconnect();
  });
  it('should update courses in the DB - filter by id only, 1 item - and return count only by default', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'Test bulk create course updated'
          },
          filters: { id: dataPreUpdateBody.result.items[0].id }
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.items).toBeUndefined();
    expect(responseBody.result.originalItems).toBeUndefined();
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items.length).toEqual(
      dataPreUpdateBody.result.items.length
    );
    expect(dataPostUpdateBody.result.items[0].id).toEqual(
      dataPreUpdateBody.result.items[0].id
    );
    expect(dataPostUpdateBody.result.items[0].courseTypeId).toEqual(
      dataPreUpdateBody.result.items[0].courseTypeId
    );
    expect(dataPostUpdateBody.result.items[0].name).toEqual(
      'Test bulk create course updated'
    );
  });
  it('should update courses in the DB - filter by id only, 1 item - and return updated data if specified', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'Test bulk create course updated again'
          },
          filters: { id: dataPreUpdateBody.result.items[0].id },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(
      dataPreUpdateBody.result.items[0].id
    );
    expect(responseBody.result.items[0].courseTypeId).toEqual(
      dataPreUpdateBody.result.items[0].courseTypeId
    );
    expect(responseBody.result.items[0].name).toEqual(
      'Test bulk create course updated again'
    );
    expect(responseBody.result.originalItems).toBeUndefined();
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items.length).toEqual(
      dataPreUpdateBody.result.items.length
    );
    expect(dataPostUpdateBody.result.items[0].id).toEqual(
      dataPreUpdateBody.result.items[0].id
    );
    expect(dataPostUpdateBody.result.items[0].courseTypeId).toEqual(
      dataPreUpdateBody.result.items[0].courseTypeId
    );
    expect(dataPostUpdateBody.result.items[0].name).toEqual(
      'Test bulk create course updated again'
    );
  });
  it('should update courses in the DB - filter by id only, 1 item - and return both the updated and the original data if specified', async () => {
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
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'Test bulk create course updated again and again'
          },
          filters: { id: dataPreBulkCreateBody.result.items[0].id },
          returnOriginalItems: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.items).toBeUndefined();
    expect(responseBody.result).toHaveProperty('originalItems');
    expect(responseBody.result.originalItems).toHaveLength(1);
    expect(responseBody.result.originalItems[0].id).toEqual(
      dataPreBulkCreateBody.result.items[0].id
    );
    expect(responseBody.result.originalItems[0].courseTypeId).toEqual(
      dataPreBulkCreateBody.result.items[0].courseTypeId
    );
    expect(responseBody.result.originalItems[0].name).toEqual(
      dataPreBulkCreateBody.result.items[0].name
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
    expect(dataPostBulkCreateBody.result.items[0].id).toEqual(
      dataPreBulkCreateBody.result.items[0].id
    );
    expect(dataPostBulkCreateBody.result.items[0].courseTypeId).toEqual(
      dataPreBulkCreateBody.result.items[0].courseTypeId
    );
    expect(dataPostBulkCreateBody.result.items[0].name).toEqual(
      'Test bulk create course updated again and again'
    );
  });
  it('should throw an error when trying to update courses in the DB without filters', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'This will fail'
          },
          filters: {}
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual('filters must be a non-empty object');
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items).toEqual(
      dataPreUpdateBody.result.items
    );
  });
  it('should throw a validation error when trying to update courses in the DB with duplicate unique fields', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
    // copy the unique fields (courseTypeId + name) of another existing course
    const existingCourse = preItems[1];
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            courseTypeId: existingCourse.courseTypeId,
            name: existingCourse.name
          },
          filters: { id: preItems[0].id }
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      `[RBDEntityService][ER_DUP_ENTRY]: Duplicate entry '${existingCourse.courseTypeId}-${existingCourse.name}' for key 'COURSES_UNIQUE_IDX_0'.`
    );
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items).toEqual(
      dataPreUpdateBody.result.items
    );
  });
  it('should throw an error when trying to update courses in the DB with a null value inside a simple array filter', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'This will fail'
          },
          filters: { id: [dataPreUpdateBody.result.items[0].id, null] }
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilderService][courses]: Invalid simple array filter on field id  (alias: id) - cannot contain null values.'
    );
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items).toEqual(
      dataPreUpdateBody.result.items
    );
  });
  it('should throw an error when trying to update courses in the DB with filters nested deeper than the max depth', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    // every array level adds 1 to the depth, except for the innermost simple array - 12 levels reach depth 11 (max is 10)
    let nestedIdFilter: unknown[] = [dataPreUpdateBody.result.items[0].id];
    for (let i = 0; i < 11; i++) {
      nestedIdFilter = [nestedIdFilter];
    }
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'This will fail'
          },
          filters: { id: nestedIdFilter }
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      '[SQLQueryBuilderService][courses]: Max depth of 10 exceeded.'
    );
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items).toEqual(
      dataPreUpdateBody.result.items
    );
  });
  it('should update courses in the DB - filter by id + other fields - simple filters', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'Test update course - simple filters'
          },
          filters: {
            courseTypeId: dataPreUpdateBody.result.items[0].courseTypeId,
            id: dataPreUpdateBody.result.items[0].id
          },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(
      dataPreUpdateBody.result.items[0].id
    );
    expect(responseBody.result.items[0].courseTypeId).toEqual(
      dataPreUpdateBody.result.items[0].courseTypeId
    );
    expect(responseBody.result.items[0].name).toEqual(
      'Test update course - simple filters'
    );
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items.length).toEqual(
      dataPreUpdateBody.result.items.length
    );
    expect(dataPostUpdateBody.result.items[0].id).toEqual(
      dataPreUpdateBody.result.items[0].id
    );
    expect(dataPostUpdateBody.result.items[0].name).toEqual(
      'Test update course - simple filters'
    );
    expect(dataPostUpdateBody.result.items.slice(1)).toEqual(
      dataPreUpdateBody.result.items.slice(1)
    );
  });
  it('should update courses in the DB - filter by id + other fields - array of filters', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
    // the two courses must have different course types, so that the new name doesn't break the unique index
    const firstCourse = preItems[0];
    let secondCourse = firstCourse;
    for (const item of preItems) {
      if (item.courseTypeId !== firstCourse.courseTypeId) {
        secondCourse = item;
        break;
      }
    }
    expect(secondCourse.courseTypeId).not.toEqual(firstCourse.courseTypeId);
    const courseIds = [firstCourse.id, secondCourse.id];
    const expectedItems = new Map<number, TestCourse>([
      [firstCourse.id, firstCourse],
      [secondCourse.id, secondCourse]
    ]);
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'Test update course - array of filters'
          },
          filters: {
            courseTypeId: [firstCourse.courseTypeId, secondCourse.courseTypeId],
            id: courseIds
          },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(2);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(2);
    const updatedItems: TestCourse[] = responseBody.result.items;
    for (const i in updatedItems) {
      const item = updatedItems[i];
      expect(expectedItems.has(item.id)).toEqual(true);
      expect(item.name).toEqual('Test update course - array of filters');
    }
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items.length).toEqual(
      dataPreUpdateBody.result.items.length
    );
    const postItems: TestCourse[] = dataPostUpdateBody.result.items;
    const postItemsById = new Map<number, TestCourse>();
    for (const i in postItems) {
      postItemsById.set(postItems[i].id, postItems[i]);
    }
    // the items that didn't match the filters must remain the same
    const unchangedPreItems: TestCourse[] = [];
    const unchangedPostItems: (TestCourse | undefined)[] = [];
    for (const i in preItems) {
      const item = preItems[i];
      if (!expectedItems.has(item.id)) {
        unchangedPreItems.push(item);
        unchangedPostItems.push(postItemsById.get(item.id));
      }
    }
    expect(unchangedPostItems).toEqual(unchangedPreItems);
    for (const expectedItem of expectedItems) {
      const [id, preItem] = expectedItem;
      expect(postItemsById.get(id)).toMatchObject({
        categoryId: preItem.categoryId,
        courseTypeId: preItem.courseTypeId,
        createdAt: preItem.createdAt,
        name: 'Test update course - array of filters'
      });
    }
  });
  it('should update courses in the DB - filter by id + other fields - $and operator on a field', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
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
          data: {
            categoryId: 1
          },
          filters: {
            courseTypeId,
            id: { $and: [{ $gte: lowId }, { $lte: highId }] }
          },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(expectedItems.size);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(expectedItems.size);
    const updatedItems: TestCourse[] = responseBody.result.items;
    for (const i in updatedItems) {
      const item = updatedItems[i];
      expect(expectedItems.has(item.id)).toEqual(true);
      expect(item.categoryId).toEqual(1);
    }
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items.length).toEqual(
      dataPreUpdateBody.result.items.length
    );
    const postItems: TestCourse[] = dataPostUpdateBody.result.items;
    const postItemsById = new Map<number, TestCourse>();
    for (const i in postItems) {
      postItemsById.set(postItems[i].id, postItems[i]);
    }
    // the items that didn't match the filters must remain the same
    const unchangedPreItems: TestCourse[] = [];
    const unchangedPostItems: (TestCourse | undefined)[] = [];
    for (const i in preItems) {
      const item = preItems[i];
      if (!expectedItems.has(item.id)) {
        unchangedPreItems.push(item);
        unchangedPostItems.push(postItemsById.get(item.id));
      }
    }
    expect(unchangedPostItems).toEqual(unchangedPreItems);
    for (const expectedItem of expectedItems) {
      const [id, preItem] = expectedItem;
      expect(postItemsById.get(id)).toMatchObject({
        categoryId: 1,
        courseTypeId: preItem.courseTypeId,
        createdAt: preItem.createdAt,
        name: preItem.name
      });
    }
  });
  it('should update courses in the DB - filter by id + other fields - $or operator on a field', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
    // the courseTypeId filter should exclude the second course, matched by the $or operator
    const firstCourse = preItems[0];
    let secondCourse = firstCourse;
    for (const item of preItems) {
      if (item.courseTypeId !== firstCourse.courseTypeId) {
        secondCourse = item;
        break;
      }
    }
    expect(secondCourse.courseTypeId).not.toEqual(firstCourse.courseTypeId);
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'Test update course - $or operator'
          },
          filters: {
            courseTypeId: firstCourse.courseTypeId,
            id: { $or: [firstCourse.id, secondCourse.id] }
          },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(firstCourse.id);
    expect(responseBody.result.items[0].name).toEqual(
      'Test update course - $or operator'
    );
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items.length).toEqual(
      dataPreUpdateBody.result.items.length
    );
    expect(dataPostUpdateBody.result.items[0].id).toEqual(firstCourse.id);
    expect(dataPostUpdateBody.result.items[0].name).toEqual(
      'Test update course - $or operator'
    );
    expect(dataPostUpdateBody.result.items.slice(1)).toEqual(
      dataPreUpdateBody.result.items.slice(1)
    );
  });
  it('should update courses in the DB - filter by id + other fields - $gt and $lt operators on a field', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
    const courseTypeId = preItems[0].courseTypeId;
    const highId = preItems[0].id;
    const lowId = preItems[5].id;
    const expectedItems = new Map<number, TestCourse>();
    for (const i in preItems) {
      const item = preItems[i];
      if (
        item.id > lowId &&
        item.id < highId &&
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
          data: {
            categoryId: 1
          },
          filters: {
            courseTypeId,
            id: { $gt: lowId, $lt: highId }
          },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(expectedItems.size);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(expectedItems.size);
    const updatedItems: TestCourse[] = responseBody.result.items;
    for (const i in updatedItems) {
      const item = updatedItems[i];
      expect(expectedItems.has(item.id)).toEqual(true);
      expect(item.categoryId).toEqual(1);
    }
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items.length).toEqual(
      dataPreUpdateBody.result.items.length
    );
    const postItems: TestCourse[] = dataPostUpdateBody.result.items;
    const postItemsById = new Map<number, TestCourse>();
    for (const i in postItems) {
      postItemsById.set(postItems[i].id, postItems[i]);
    }
    // the items that didn't match the filters must remain the same
    const unchangedPreItems: TestCourse[] = [];
    const unchangedPostItems: (TestCourse | undefined)[] = [];
    for (const i in preItems) {
      const item = preItems[i];
      if (!expectedItems.has(item.id)) {
        unchangedPreItems.push(item);
        unchangedPostItems.push(postItemsById.get(item.id));
      }
    }
    expect(unchangedPostItems).toEqual(unchangedPreItems);
    for (const expectedItem of expectedItems) {
      const [id, preItem] = expectedItem;
      expect(postItemsById.get(id)).toMatchObject({
        categoryId: 1,
        courseTypeId: preItem.courseTypeId,
        createdAt: preItem.createdAt,
        name: preItem.name
      });
    }
  });
  it('should update courses in the DB - filter by id + other fields - $gte and $lte operators on a field', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
    // use the other course type, compared to the $gt and $lt case
    let courseTypeId = preItems[0].courseTypeId;
    for (const item of preItems) {
      if (item.courseTypeId !== preItems[0].courseTypeId) {
        courseTypeId = item.courseTypeId;
        break;
      }
    }
    expect(courseTypeId).not.toEqual(preItems[0].courseTypeId);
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
          data: {
            categoryId: 1
          },
          filters: {
            courseTypeId,
            id: { $gte: lowId, $lte: highId }
          },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(expectedItems.size);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(expectedItems.size);
    const updatedItems: TestCourse[] = responseBody.result.items;
    for (const i in updatedItems) {
      const item = updatedItems[i];
      expect(expectedItems.has(item.id)).toEqual(true);
      expect(item.categoryId).toEqual(1);
    }
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items.length).toEqual(
      dataPreUpdateBody.result.items.length
    );
    const postItems: TestCourse[] = dataPostUpdateBody.result.items;
    const postItemsById = new Map<number, TestCourse>();
    for (const i in postItems) {
      postItemsById.set(postItems[i].id, postItems[i]);
    }
    // the items that didn't match the filters must remain the same
    const unchangedPreItems: TestCourse[] = [];
    const unchangedPostItems: (TestCourse | undefined)[] = [];
    for (const i in preItems) {
      const item = preItems[i];
      if (!expectedItems.has(item.id)) {
        unchangedPreItems.push(item);
        unchangedPostItems.push(postItemsById.get(item.id));
      }
    }
    expect(unchangedPostItems).toEqual(unchangedPreItems);
    for (const expectedItem of expectedItems) {
      const [id, preItem] = expectedItem;
      expect(postItemsById.get(id)).toMatchObject({
        categoryId: 1,
        courseTypeId: preItem.courseTypeId,
        createdAt: preItem.createdAt,
        name: preItem.name
      });
    }
  });
  it('should update courses in the DB - filter by id + other fields - full range of filters', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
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
          data: {
            categoryId: 1
          },
          filters: {
            courseTypeId: courseTypeIds,
            id: {
              $and: [{ $gte: lowId }, { $lte: highId }],
              $not: [firstCourse.id]
            },
            name: { $like: '%Test%' }
          },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(expectedItems.size);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(expectedItems.size);
    const updatedItems: TestCourse[] = responseBody.result.items;
    for (const i in updatedItems) {
      const item = updatedItems[i];
      expect(expectedItems.has(item.id)).toEqual(true);
      expect(item.categoryId).toEqual(1);
    }
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items.length).toEqual(
      dataPreUpdateBody.result.items.length
    );
    const postItems: TestCourse[] = dataPostUpdateBody.result.items;
    const postItemsById = new Map<number, TestCourse>();
    for (const i in postItems) {
      postItemsById.set(postItems[i].id, postItems[i]);
    }
    // the items that didn't match the filters must remain the same
    const unchangedPreItems: TestCourse[] = [];
    const unchangedPostItems: (TestCourse | undefined)[] = [];
    for (const i in preItems) {
      const item = preItems[i];
      if (!expectedItems.has(item.id)) {
        unchangedPreItems.push(item);
        unchangedPostItems.push(postItemsById.get(item.id));
      }
    }
    expect(unchangedPostItems).toEqual(unchangedPreItems);
    for (const expectedItem of expectedItems) {
      const [id, preItem] = expectedItem;
      expect(postItemsById.get(id)).toMatchObject({
        categoryId: 1,
        courseTypeId: preItem.courseTypeId,
        createdAt: preItem.createdAt,
        name: preItem.name
      });
    }
  });
  it('should not update any courses in the DB if no items are found - and return empty data if specified', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'This will not be applied'
          },
          // returnOriginalItems forces the search for the items before the update
          filters: {
            courseTypeId: 1758,
            id: dataPreUpdateBody.result.items[0].id
          },
          returnData: true,
          returnOriginalItems: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(0);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(0);
    expect(responseBody.result).toHaveProperty('originalItems');
    expect(responseBody.result.originalItems).toHaveLength(0);
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items).toEqual(
      dataPreUpdateBody.result.items
    );
  });
  it('should not update any courses in the DB if no items are found - and return empty original data only if specified', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'This will not be applied'
          },
          filters: {
            courseTypeId: 1758,
            id: dataPreUpdateBody.result.items[0].id
          },
          returnOriginalItems: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(0);
    expect(responseBody.result).not.toHaveProperty('items');
    expect(responseBody.result).toHaveProperty('originalItems');
    expect(responseBody.result.originalItems).toHaveLength(0);
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items).toEqual(
      dataPreUpdateBody.result.items
    );
  });
  it('should not update any courses in the DB if no items are found due to relation filters - and return count only by default', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'This will not be applied'
          },
          filters: {
            'courseType.id': 1758,
            id: dataPreUpdateBody.result.items[0].id
          }
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(0);
    expect(responseBody.result).not.toHaveProperty('items');
    expect(responseBody.result).not.toHaveProperty('originalItems');
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items).toEqual(
      dataPreUpdateBody.result.items
    );
  });
  it('should update courses in the DB - filter by id + relation fields - and return both the updated and the original data without the relations', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
    const courseToUpdate = preItems[0];
    const newName = 'Test update course - relation filters';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: newName
          },
          filters: {
            'courseType.id': courseToUpdate.courseTypeId,
            id: courseToUpdate.id
          },
          returnData: true,
          returnOriginalItems: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result).toHaveProperty('items');
    expect(responseBody.result.items).toHaveLength(1);
    const [updatedItem] = responseBody.result.items;
    expect(updatedItem.id).toEqual(courseToUpdate.id);
    expect(updatedItem.name).toEqual(newName);
    // the relations joined for the search must be removed from the returned data
    expect(updatedItem).not.toHaveProperty('courseType');
    expect(responseBody.result).toHaveProperty('originalItems');
    expect(responseBody.result.originalItems).toHaveLength(1);
    const [originalItem] = responseBody.result.originalItems;
    expect(originalItem.id).toEqual(courseToUpdate.id);
    expect(originalItem.name).toEqual(courseToUpdate.name);
    expect(originalItem).not.toHaveProperty('courseType');
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    const postItems: TestCourse[] = dataPostUpdateBody.result.items;
    expect(postItems.length).toEqual(preItems.length);
    expect(postItems[0].id).toEqual(courseToUpdate.id);
    expect(postItems[0].name).toEqual(newName);
    expect(postItems.slice(1)).toEqual(preItems.slice(1));
  });
  it('should update courses in the cache - filter by id only', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
    expect(preItems.length).toBeGreaterThan(0);
    const courseToUpdate = preItems[0];
    const preItemsById = new Map<number, TestCourse>();
    for (const i in preItems) {
      const item = preItems[i];
      preItemsById.set(item.id, item);
    }
    const newName = 'Test update course in the cache';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: newName
          },
          dataServices: ['cache'],
          filters: { id: courseToUpdate.id }
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('result');
    expect(responseBody.result).toHaveProperty('count');
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result).not.toHaveProperty('items');
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    const postItems: TestCourse[] = dataPostUpdateBody.result.items;
    expect(postItems.length).toEqual(preItems.length);
    const postItemsById = new Map<number, TestCourse>();
    for (const i in postItems) {
      postItemsById.set(postItems[i].id, postItems[i]);
    }
    const updatedCourse = postItemsById.get(courseToUpdate.id);
    expect(updatedCourse).toEqual({
      ...courseToUpdate,
      name: newName,
      updatedAt: expect.any(String)
    });
    expect(Date.parse(String(updatedCourse?.updatedAt))).toBeGreaterThan(
      Date.parse(String(courseToUpdate.updatedAt))
    );
    postItemsById.delete(courseToUpdate.id);
    preItemsById.delete(courseToUpdate.id);
    expect(postItemsById).toEqual(preItemsById);
  });
  it('should throw an error when trying to update courses in the cache without an id filter', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
    expect(preItems.length).toBeGreaterThan(0);
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'This will fail'
          },
          dataServices: ['cache'],
          filters: { name: preItems[0].name }
        }),
        method: HttpMethod.PATCH.toUpperCase()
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
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items).toEqual(
      dataPreUpdateBody.result.items
    );
  });
  it('should update courses in the cache - filter by id and a non-primary key field - only when both match', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
    expect(preItems.length).toBeGreaterThan(0);
    const courseToUpdate = preItems[0];
    const newName = 'Test update course in the cache by id and type';
    const responseWithOtherType = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        body: JSON.stringify({
          data: { name: newName },
          dataServices: ['cache'],
          filters: {
            courseTypeId: courseToUpdate.courseTypeId + 1000,
            id: courseToUpdate.id
          }
        }),
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(responseWithOtherType.status).toEqual(HttpStatus.OK);
    const responseWithOtherTypeBody = await responseWithOtherType.json();
    expect(responseWithOtherTypeBody.result.count).toEqual(0);
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        body: JSON.stringify({
          data: { name: newName },
          dataServices: ['cache'],
          filters: {
            courseTypeId: courseToUpdate.courseTypeId,
            id: courseToUpdate.id
          },
          returnData: true
        }),
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.items[0].id).toEqual(courseToUpdate.id);
    expect(responseBody.result.items[0].name).toEqual(newName);
  });
  it('should not update any courses in the cache if no items are found - and return empty data and original data if specified', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: 'This will not be saved'
          },
          dataServices: ['cache'],
          filters: { id: 999999 },
          returnData: true,
          returnOriginalItems: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result).toEqual({
      count: 0,
      items: [],
      originalItems: []
    });
  });
  it('should update courses in the cache - filter by id only - and return updated data if specified', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPreUpdateBody = await dataPreUpdate.json();
    const preItems: TestCourse[] = dataPreUpdateBody.result.items;
    expect(preItems.length).toBeGreaterThan(0);
    const courseToUpdate = preItems[0];
    const newName = 'Test update course in the cache with returned data';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: newName
          },
          dataServices: ['cache'],
          filters: { id: courseToUpdate.id },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(courseToUpdate.id);
    expect(responseBody.result.items[0].name).toEqual(newName);
    expect(responseBody.result.items[0].courseTypeId).toEqual(
      courseToUpdate.courseTypeId
    );
    expect(responseBody.result).not.toHaveProperty('originalItems');
  });
  it("should update courses in the DB - with options overrides for a data service that isn't used", async () => {
    const newName = 'Test update course with unused options overrides';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: newName
          },
          filters: { id: 1 },
          optionsOverridesByService: {
            cache: { returnData: true, runOnNoFirstServiceResultOnly: false }
          },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(1);
    expect(responseBody.result.items[0].name).toEqual(newName);
  });
  it('should update courses in the DB - filter by id + a null value', async () => {
    const newName = 'Test update course with a null filter';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: newName
          },
          filters: { categoryId: null, id: 1 },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(1);
    expect(responseBody.result.items[0].categoryId).toBeNull();
    expect(responseBody.result.items[0].name).toEqual(newName);
  });
  it('should update courses in the DB - filter by id + a $not operator with a null value', async () => {
    const newName = 'Test update course with a $not null filter';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            name: newName
          },
          filters: { categoryId: { $not: null }, id: 4 },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(4);
    expect(responseBody.result.items[0].categoryId).not.toBeNull();
    expect(responseBody.result.items[0].name).toEqual(newName);
  });
  it('should update courses in the DB - filter by id + an empty object, which is ignored - and update none when an empty list or an $or with an empty list is added to the filters', async () => {
    const newName = 'Test update course with ignored filters';
    const headers = {
      authorization: `Bearer ${adminAccessToken}`,
      'content-type': 'application/json'
    };
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers,
        body: JSON.stringify({
          data: {
            name: newName
          },
          filters: { categoryId: {}, id: 1 },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(1);
    expect(responseBody.result.items[0].name).toEqual(newName);
    const filtersThatMatchNothing = [
      { courseTypeId: [], id: 1 },
      { id: 1, name: { $or: [] } }
    ];
    for (const filters of filtersThatMatchNothing) {
      const emptyListResponse = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
        {
          headers,
          body: JSON.stringify({
            data: { name: 'Test update course that matches nothing' },
            filters,
            returnData: true
          }),
          method: HttpMethod.PATCH.toUpperCase()
        }
      );
      expect(emptyListResponse.status).toEqual(HttpStatus.OK);
      const emptyListBody = await emptyListResponse.json();
      expect(emptyListBody.result).toEqual({ count: 0, items: [] });
    }
    const course = await findCourse(adminAccessToken, 'main', 1);
    expect(course?.name).toEqual(newName);
  });
  it('should throw a bad request error and change no courses when a filter has no operator', async () => {
    const coursesPreUpdate = await requestCourses<{
      result: { items: TestCourse[] };
    }>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      '?findAll=true&orderBy[id]=asc'
    );
    expect(coursesPreUpdate.status).toEqual(HttpStatus.OK);
    expect(coursesPreUpdate.body.result.items.length).toBeGreaterThan(1);
    const response = await requestCoursesWithBody<{ error: string }>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: { name: 'Test update course without filter operators' },
          filters: { name: {} }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(response.body.error).toEqual(
      'At least one filter field for update is required.'
    );
    const coursesPostUpdate = await requestCourses<{
      result: { items: TestCourse[] };
    }>(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      '?findAll=true&orderBy[id]=asc'
    );
    expect(coursesPostUpdate.body.result.items).toEqual(
      coursesPreUpdate.body.result.items
    );
  });
  it('should update a course in the hashmap cache - filter by id - and return updated data if specified', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: { name: 'Test update course in the hashmap cache' },
          dataServices: ['cacheHashmap'],
          filters: { id: 4 },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(4);
    expect(responseBody.result.items[0].name).toEqual(
      'Test update course in the hashmap cache'
    );
    const dataPostUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?dataServices[]=cacheHashmap&findAll=true&individualSearch=true&filters[id]=4`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostUpdateBody = await dataPostUpdate.json();
    expect(dataPostUpdateBody.result.items[0].name).toEqual(
      'Test update course in the hashmap cache'
    );
  });
  it('should write an audit log entry for each course update request, with the update data and the filters', async () => {
    const auditLogs = await findCourseAuditLogs(
      adminAccessToken,
      '1',
      'update'
    );
    // the datetime has a precision of seconds, so the entries of the cases above are matched by their data, not order
    const matchingAuditLogs: TestEntityAuditLog[] = [];
    for (const i in auditLogs) {
      const auditLog = auditLogs[i];
      if (auditLog.dataAfter.name === 'Test update course with a null filter') {
        matchingAuditLogs.push(auditLog);
      }
    }
    expect(matchingAuditLogs).toHaveLength(1);
    expect(matchingAuditLogs[0].dataAfter).toEqual({
      name: 'Test update course with a null filter'
    });
    // ClickHouse's JSON type doesn't store null values, so the categoryId: null filter isn't in the entry
    expect(matchingAuditLogs[0].entityPrimaryKeysAdditionalData).toEqual({
      filters: { id: 1 }
    });
  });
  it('should update courses in the cache - filter by id only - and return both the updated and the original data if specified', async () => {
    const dataPreUpdate = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses?findAll=true&orderBy[id]=desc&dataServices[]=cache`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const preItems: TestCourse[] = (await dataPreUpdate.json()).result.items;
    expect(preItems.length).toBeGreaterThan(0);
    const courseToUpdate = preItems[0];
    const newName = 'Test update course in the cache with original data';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: { name: newName },
          dataServices: ['cache'],
          filters: { id: courseToUpdate.id },
          returnData: true,
          returnOriginalItems: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].name).toEqual(newName);
    expect(responseBody.result.originalItems).toHaveLength(1);
    expect(responseBody.result.originalItems[0].name).toEqual(
      courseToUpdate.name
    );
  });
  it('should update courses in the DB without the input fields that are not columns of the course', async () => {
    const newName = 'Test update course with an unknown field';
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: { name: newName, unknownField: 'unknown' },
          filters: { id: 1 },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].name).toEqual(newName);
    expect(responseBody.result.items[0]).not.toHaveProperty('unknownField');
  });
  it('should update no courses in the DB when filtering by a name that no course has, and log the update without a primary key', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: { name: 'Test update course that does not exist' },
          filters: { name: 'No such course' },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.items).toHaveLength(0);
  });
  it('should assign two roles to a user and remove them again, through the many-to-many relation of the user update', async () => {
    const user = await findUserByEmail(adminAccessToken, 'user1@node-c.com');
    const roleIdsPreUpdate = await findAssignedRoleIds(
      adminAccessToken,
      user.id
    );
    expect(roleIdsPreUpdate).not.toContain(1);
    expect(roleIdsPreUpdate).not.toContain(3);
    const assignResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: { assignedRoles: [{ id: 1 }, { id: 3 }] },
          filters: { id: user.id },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(assignResponse.status).toEqual(HttpStatus.OK);
    const assignResponseBody = await assignResponse.json();
    expect(assignResponseBody.result.count).toEqual(1);
    expect(assignResponseBody.result.items[0].id).toEqual(user.id);
    expect(assignResponseBody.result).not.toHaveProperty('originalItems');
    expect(await findAssignedRoleIds(adminAccessToken, user.id)).toEqual(
      [...roleIdsPreUpdate, 1, 3].sort((a, b) => a - b)
    );
    const removeResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            assignedRoles: [
              { deleted: true, id: 1 },
              { deleted: true, id: 3 }
            ]
          },
          filters: { id: user.id },
          returnOriginalItems: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(removeResponse.status).toEqual(HttpStatus.OK);
    const removeResponseBody = await removeResponse.json();
    expect(removeResponseBody.result.originalItems[0].id).toEqual(user.id);
    expect(removeResponseBody.result).not.toHaveProperty('items');
    expect(await findAssignedRoleIds(adminAccessToken, user.id)).toEqual(
      roleIdsPreUpdate
    );
  });
  it('should throw an error when trying to update users in the DB with a filter on a field of a relation, since only the columns of the user are allowed', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: { firstName: 'Test update user by role' },
          filters: { 'assignedRoles.id': 1 }
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      'At least one filter field for update is required.'
    );
  });
  it('should update users in the DB - filter by id - and return updated data if specified', async () => {
    const userPreUpdate = await findUserByEmail(
      adminAccessToken,
      'user1@node-c.com'
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            firstName: `${userPreUpdate.firstName} updated`
          },
          filters: { id: userPreUpdate.id },
          returnData: true
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(1);
    expect(responseBody.result.items).toHaveLength(1);
    expect(responseBody.result.items[0].id).toEqual(userPreUpdate.id);
    expect(responseBody.result.items[0].firstName).toEqual(
      `${userPreUpdate.firstName} updated`
    );
    expect(responseBody.result.items[0].lastName).toEqual(
      userPreUpdate.lastName
    );
    const userPostUpdate = await findUserByEmail(
      adminAccessToken,
      'user1@node-c.com'
    );
    expect(userPostUpdate.firstName).toEqual(
      `${userPreUpdate.firstName} updated`
    );
  });
  it("should throw an error when trying to update a user's password with one that doesn't meet the requirements", async () => {
    const userPreUpdate = await findUserByEmail(
      adminAccessToken,
      'user1@node-c.com'
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            firstName: userPreUpdate.firstName,
            plainTextPassword: 'weak'
          },
          filters: { id: userPreUpdate.id }
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      'The password must contain at least 8 characters, 1 uppercase letter, 1 lowercase letter and 1 number.'
    );
  });
  it("should throw an error when trying to update only the password of a user, since it can't be updated this way", async () => {
    const userPreUpdate = await findUserByEmail(
      adminAccessToken,
      'user1@node-c.com'
    );
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/users`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          data: {
            password: 'NewPassword1'
          },
          filters: { id: userPreUpdate.id }
        }),
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(400);
  });
  it('should add a lesson to a course and change its name with one update, through the many-to-many relation of the course update', async () => {
    const {
      courses: [course],
      lessonIds: [lessonIdsPreUpdate]
    } = await findCoursesWithLessons(
      adminAccessToken,
      `filters[name]=${encodeURIComponent('Test create course')}`
    );
    expect(lessonIdsPreUpdate).toEqual([7, 8]);
    const response = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: {
            lessons: [{ id: 9 }],
            name: 'Test create course with lessons'
          },
          filters: { id: course.id }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const {
      courses: [updatedCourse],
      lessonIds: [lessonIdsPostUpdate]
    } = await findCoursesWithLessons(
      adminAccessToken,
      `filters[id]=${course.id}`
    );
    expect(updatedCourse.name).toEqual('Test create course with lessons');
    expect(lessonIdsPostUpdate).toEqual([7, 8, 9]);
    const restoreResponse = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: {
            lessons: [{ deleted: true, id: 9 }],
            name: 'Test create course'
          },
          filters: { id: course.id }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(restoreResponse.status).toEqual(HttpStatus.OK);
    const {
      courses: [restoredCourse],
      lessonIds: [lessonIdsPostRestore]
    } = await findCoursesWithLessons(
      adminAccessToken,
      `filters[id]=${course.id}`
    );
    expect(restoredCourse.name).toEqual('Test create course');
    expect(lessonIdsPostRestore).toEqual([7, 8]);
  });
  it('should remove a lesson from a course and add it back with updates that only have the many-to-many field', async () => {
    const {
      courses: [course]
    } = await findCoursesWithLessons(
      adminAccessToken,
      `filters[name]=${encodeURIComponent('Test create course')}`
    );
    const removeResponse = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: { lessons: [{ deleted: true, id: 7 }] },
          filters: { id: course.id }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(removeResponse.status).toEqual(HttpStatus.OK);
    expect(removeResponse.body.result).toEqual({ count: 1 });
    expect(
      (
        await findCoursesWithLessons(
          adminAccessToken,
          `filters[id]=${course.id}`
        )
      ).lessonIds
    ).toEqual([[8]]);
    const addResponse = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: { lessons: [{ id: 7 }] },
          filters: { id: course.id }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(addResponse.status).toEqual(HttpStatus.OK);
    expect(
      (
        await findCoursesWithLessons(
          adminAccessToken,
          `filters[id]=${course.id}`
        )
      ).lessonIds
    ).toEqual([[7, 8]]);
  });
  it("should fail to update a course with a lesson that doesn't exist, and roll back the name change of the same update", async () => {
    const {
      courses: [course]
    } = await findCoursesWithLessons(
      adminAccessToken,
      `filters[name]=${encodeURIComponent('Test create course')}`
    );
    const response = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: {
            lessons: [{ id: 999 }],
            name: 'Test create course with a missing lesson'
          },
          filters: { id: course.id }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(response.body.error).toContain('ER_NO_REFERENCED_ROW_2');
    const {
      courses: [coursePostUpdate],
      lessonIds
    } = await findCoursesWithLessons(
      adminAccessToken,
      `filters[id]=${course.id}`
    );
    expect(coursePostUpdate.name).toEqual('Test create course');
    expect(lessonIds).toEqual([[7, 8]]);
  });
  it('should fail to add a lesson that a course already has', async () => {
    const {
      courses: [course]
    } = await findCoursesWithLessons(
      adminAccessToken,
      `filters[name]=${encodeURIComponent('Test create course')}`
    );
    const response = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: { lessons: [{ id: 8 }] },
          filters: { id: course.id }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(response.body.error).toContain('ER_DUP_ENTRY');
    expect(
      (
        await findCoursesWithLessons(
          adminAccessToken,
          `filters[id]=${course.id}`
        )
      ).lessonIds
    ).toEqual([[7, 8]]);
  });
  it("should fail to update a course when its many-to-many field isn't an array", async () => {
    const {
      courses: [course]
    } = await findCoursesWithLessons(
      adminAccessToken,
      `filters[name]=${encodeURIComponent('Test create course')}`
    );
    const response = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: { lessons: { id: 9 } },
          filters: { id: course.id }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect(response.body.error).toEqual(
      'The value of the many-to-many field "lessons" must be an array.'
    );
  });
  it('should add a lesson to several courses with one update, and remove it from all of them with another', async () => {
    const { courses } = await findCoursesWithLessons(
      adminAccessToken,
      'filters[lessons.id]=9'
    );
    const courseIds: number[] = [];
    for (const course of courses) {
      // the seeded course 4 has lesson 9 too
      if (course.id > 4) {
        courseIds.push(course.id);
      }
    }
    expect(courseIds).toHaveLength(2);
    const coursesQuery = `filters[id]=${courseIds[0]}&filters[id]=${courseIds[1]}`;
    const preUpdate = await findCoursesWithLessons(
      adminAccessToken,
      coursesQuery
    );
    expect(preUpdate.lessonIds).toEqual([[9], [7, 9]]);
    const addResponse = await requestCoursesWithBody<{
      result: { count: number };
    }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
      body: {
        data: { lessons: [{ id: 8 }] },
        filters: { id: courseIds },
        returnData: true
      },
      method: HttpMethod.PATCH,
      path: ''
    });
    expect(addResponse.status).toEqual(HttpStatus.OK);
    expect(addResponse.body.result.count).toEqual(2);
    expect(
      (await findCoursesWithLessons(adminAccessToken, coursesQuery)).lessonIds
    ).toEqual([
      [8, 9],
      [7, 8, 9]
    ]);
    const removeResponse = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: { lessons: [{ deleted: true, id: 8 }] },
          filters: { id: courseIds }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(removeResponse.status).toEqual(HttpStatus.OK);
    expect(
      (await findCoursesWithLessons(adminAccessToken, coursesQuery)).lessonIds
    ).toEqual(preUpdate.lessonIds);
  });
  it('should complete the progress of one tournament of a user in place, keeping the other tournaments of the user', async () => {
    const chessOpenTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Open'
    );
    const goMastersTournamentId = await findTournamentId(
      adminAccessToken,
      'Go Masters'
    );
    const completedProgress = {
      progress: 100,
      status: DataCacheHashmapUserTournamentsProgressStatus.Completed,
      tournamentId: chessOpenTournamentId,
      userId
    };
    const { body, status } = await requestUserTournamentsProgress<{
      result: { count: number; items: TestUserTournamentProgress[] };
    }>(adminAccessToken, {
      body: {
        data: { progress: 100 },
        filters: { tournamentId: chessOpenTournamentId, userId },
        returnData: true
      },
      method: HttpMethod.PATCH,
      path: ''
    });
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result.count).toEqual(1);
    expect(body.result.items).toEqual([completedProgress]);
    expect(await getStoredUserTournamentsProgress(client, userId)).toEqual({
      tournaments: {
        data: [
          completedProgress,
          {
            progress: 40,
            status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
            tournamentId: goMastersTournamentId,
            userId
          }
        ]
      }
    });
  });
  it('should ignore the status that a progress update sends, and set the status from the progress', async () => {
    const goMastersTournamentId = await findTournamentId(
      adminAccessToken,
      'Go Masters'
    );
    const storedProgressBefore = await getStoredUserTournamentsProgress(
      client,
      userId
    );
    const { body, status } = await requestUserTournamentsProgress<{
      result: { count: number; items: TestUserTournamentProgress[] };
    }>(adminAccessToken, {
      body: {
        data: {
          progress: 40,
          status: DataCacheHashmapUserTournamentsProgressStatus.Completed
        },
        filters: { tournamentId: goMastersTournamentId, userId },
        returnData: true
      },
      method: HttpMethod.PATCH,
      path: ''
    });
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result.items).toEqual([
      {
        progress: 40,
        status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
        tournamentId: goMastersTournamentId,
        userId
      }
    ]);
    expect(await getStoredUserTournamentsProgress(client, userId)).toEqual(
      storedProgressBefore
    );
  });
  it('should move the progress of a user to another tournament with an update, keeping the progress and the other tournaments of the user', async () => {
    const chessBlitzTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Blitz'
    );
    const chessOpenTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Open'
    );
    const goMastersTournamentId = await findTournamentId(
      adminAccessToken,
      'Go Masters'
    );
    const joinResponse = await requestUserTournamentsProgress(
      adminAccessToken,
      {
        body: {
          data: [
            {
              progress: 10,
              tournamentId: chessOpenTournamentId,
              userId: moveUserId
            },
            {
              progress: 60,
              tournamentId: goMastersTournamentId,
              userId: moveUserId
            }
          ]
        },
        method: HttpMethod.POST,
        path: '/bulk'
      }
    );
    expect(joinResponse.status).toEqual(HttpStatus.CREATED);
    const chessBlitzProgress = {
      progress: 60,
      status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
      tournamentId: chessBlitzTournamentId,
      userId: moveUserId
    };
    const { body, status } = await requestUserTournamentsProgress<{
      result: { count: number; items: TestUserTournamentProgress[] };
    }>(adminAccessToken, {
      body: {
        data: { tournamentId: chessBlitzTournamentId },
        filters: { tournamentId: goMastersTournamentId, userId: moveUserId },
        returnData: true
      },
      method: HttpMethod.PATCH,
      path: ''
    });
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result).toEqual({ count: 1, items: [chessBlitzProgress] });
    expect(await getStoredUserTournamentsProgress(client, moveUserId)).toEqual({
      tournaments: {
        data: [
          {
            progress: 10,
            status: DataCacheHashmapUserTournamentsProgressStatus.InProgress,
            tournamentId: chessOpenTournamentId,
            userId: moveUserId
          },
          chessBlitzProgress
        ]
      }
    });
  });
  it('should keep the progress of a user unchanged when an update moves it to a tournament that the user already joined or that does not exist, or when the user has not joined the tournament of the filters', async () => {
    const chessBlitzTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Blitz'
    );
    const chessOpenTournamentId = await findTournamentId(
      adminAccessToken,
      'Chess Open'
    );
    const goMastersTournamentId = await findTournamentId(
      adminAccessToken,
      'Go Masters'
    );
    const storedProgressBefore = await getStoredUserTournamentsProgress(
      client,
      moveUserId
    );
    const failedMoveCases = [
      {
        error:
          '[RedisEntityRepositoryServiceuserTournamentsProgress][Unique Error]: An inner item with the same inner primary keys already exists at tournaments.data.',
        fromTournamentId: chessBlitzTournamentId,
        toTournamentId: chessOpenTournamentId
      },
      {
        error: "The tournament 999999 doesn't exist.",
        fromTournamentId: chessBlitzTournamentId,
        toTournamentId: 999999
      }
    ];
    for (const failedMoveCase of failedMoveCases) {
      const { error, fromTournamentId, toTournamentId } = failedMoveCase;
      const { body, status } = await requestUserTournamentsProgress<{
        error: string;
      }>(adminAccessToken, {
        body: {
          data: { tournamentId: toTournamentId },
          filters: { tournamentId: fromTournamentId, userId: moveUserId }
        },
        method: HttpMethod.PATCH,
        path: ''
      });
      expect(status).toEqual(HttpStatus.BAD_REQUEST);
      expect(body.error).toEqual(error);
      expect(
        await getStoredUserTournamentsProgress(client, moveUserId)
      ).toEqual(storedProgressBefore);
    }
    const { body, status } = await requestUserTournamentsProgress<{
      result: { count: number };
    }>(adminAccessToken, {
      body: {
        data: { tournamentId: chessOpenTournamentId },
        filters: { tournamentId: goMastersTournamentId, userId: moveUserId }
      },
      method: HttpMethod.PATCH,
      path: ''
    });
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result).toEqual({ count: 0 });
    expect(await getStoredUserTournamentsProgress(client, moveUserId)).toEqual(
      storedProgressBefore
    );
  });
  it('should update a course and leave the others unchanged in the Redis cluster and sentinel modules', async () => {
    for (const moduleCase of REDIS_TOPOLOGY_MODULE_CASES) {
      const { dataServiceName } = moduleCase;
      const { body, status } = await requestCoursesWithBody<{
        result: { count: number };
      }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
        body: {
          data: { name: 'Updated course 1002' },
          dataServices: [dataServiceName],
          filters: { id: 1002 }
        },
        method: HttpMethod.PATCH,
        path: ''
      });
      expect(status).toEqual(HttpStatus.OK);
      expect(body.result.count).toEqual(1);
      expect(
        await findCourse(adminAccessToken, dataServiceName, 1002)
      ).toMatchObject({ courseTypeId: 2, name: 'Updated course 1002' });
      expect(
        await findCourse(adminAccessToken, dataServiceName, 1003)
      ).toMatchObject({ name: 'Course 1003' });
    }
  });
  it('should reject an update through the replica', async () => {
    const { status } = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: { name: 'Replica update' },
          dataServices: ['cacheSentinelReplica'],
          filters: { id: 1005 }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(status).toBeGreaterThanOrEqual(HttpStatus.BAD_REQUEST);
    expect(
      await findCourse(adminAccessToken, 'cacheSentinel', 1005)
    ).toMatchObject({ name: 'Course 1005' });
  });
  it('should return the changes and the logins of a user between two dates, newest first, and the login statistics of the user', async () => {
    const adminUser = await findUserByEmail(
      adminAccessToken,
      'admin@node-c.com'
    );
    // the stored dates have no milliseconds, so the previous cases' changes must not share the second of this one
    await wait(1100);
    const from = formatClickHouseDatetime(new Date());
    await loginUser('admin@node-c.com', 'AdminPassword');
    const createResponse = await requestCoursesWithBody<{
      result: TestCourse;
    }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
      body: { data: { courseTypeId: 1, name: 'Activity course' } },
      method: HttpMethod.POST,
      path: ''
    });
    expect(createResponse.status).toEqual(HttpStatus.CREATED);
    const courseId = createResponse.body.result.id;
    await wait(1100);
    const updateResponse = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      adminAccessToken,
      {
        body: {
          data: { name: 'Activity course (updated)' },
          filters: { id: courseId }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    expect(updateResponse.status).toEqual(HttpStatus.OK);
    const to = formatClickHouseDatetime(new Date());
    const filtersQuery =
      `findAll=true&filters[userId]=${adminUser.id}` +
      `&filters[datetime][$gte]=${encodeURIComponent(from)}&filters[datetime][$lte]=${encodeURIComponent(to)}`;
    const changesUrl = `${BASE_URL_COURSE_PLATFORM_DELEGATED}/entityAuditLogs?${filtersQuery}`;
    const loginsUrl = `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?${filtersQuery}`;
    const headers = { authorization: `Bearer ${adminAccessToken}` };
    const changesResponse = await fetch(
      `${changesUrl}&filters[entityName]=course&orderBy[datetime]=DESC`,
      { headers }
    );
    expect(changesResponse.status).toEqual(HttpStatus.OK);
    const changes: TestEntityAuditLog[] = (await changesResponse.json()).result
      .items;
    const loginsResponse = await fetch(loginsUrl, { headers });
    expect(loginsResponse.status).toEqual(HttpStatus.OK);
    const logins: TestUserLoginLog[] = (await loginsResponse.json()).result
      .items;
    const statisticsResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs/statistics?filters[userId]=${adminUser.id}`,
      { headers }
    );
    expect(statisticsResponse.status).toEqual(HttpStatus.OK);
    const loginStatistics: TestUserLoginStatistics =
      await statisticsResponse.json();
    expect(changes).toHaveLength(2);
    expect(changes[0]).toMatchObject({
      action: 'update',
      entityPrimaryKeyValue: `${courseId}`,
      requestId: expect.any(String),
      source: 'user',
      userId: adminUser.id
    });
    expect(changes[1]).toMatchObject({
      action: 'create',
      entityPrimaryKeyValue: `${courseId}`,
      requestId: expect.any(String),
      source: 'user',
      userId: adminUser.id
    });
    expect(changes[0].requestId).not.toEqual(changes[1].requestId);
    expect(logins).toHaveLength(1);
    expect(logins[0]).toMatchObject({
      durationInSeconds: expect.any(Number),
      mfaUsed: false,
      requestId: expect.any(String),
      userId: adminUser.id
    });
    expect(loginStatistics.averageDurationInSeconds).toBeGreaterThan(0);
    expect(loginStatistics.loginCount).toBeGreaterThan(1);
    expect(loginStatistics.mfaLoginCount).toEqual(0);
    const allChangesResponse = await fetch(
      `${changesUrl}&orderBy[datetime]=ASC`,
      { headers }
    );
    expect(allChangesResponse.status).toEqual(HttpStatus.OK);
    const allChanges: TestEntityAuditLog[] = (await allChangesResponse.json())
      .result.items;
    expect(allChanges).toHaveLength(2);
    expect(allChanges[1].action).toEqual('update');
    const passwordLoginsResponse = await fetch(
      `${loginsUrl}&filters[mfaUsed]=false&filters[durationInSeconds][$gte]=0.0000001`,
      { headers }
    );
    expect(passwordLoginsResponse.status).toEqual(HttpStatus.OK);
    expect((await passwordLoginsResponse.json()).result.items).toEqual(logins);
    const mfaLoginsResponse = await fetch(
      `${loginsUrl}&filters[mfaUsed]=true`,
      { headers }
    );
    expect(mfaLoginsResponse.status).toEqual(HttpStatus.OK);
    expect((await mfaLoginsResponse.json()).result.items).toEqual([]);
  });
  it('should return an error with status 400 when an admin asks for the login statistics without a valid user', async () => {
    const queries = ['', '?filters[userId]=notANumber'];
    for (const query of queries) {
      const response = await fetch(
        `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs/statistics${query}`,
        { headers: { authorization: `Bearer ${adminAccessToken}` } }
      );
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    }
  });
  it('should throw an error when trying to update a login log (not implemented for ClickHouse)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        body: JSON.stringify({
          data: { mfaUsed: true },
          filters: { userId: 1 }
        }),
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual(
      'Method ClickHouseSelectQueryBuilder.update not implemented.'
    );
  });
  it("should return an error with status 500 when the audit log entry of a change can't be stored", async () => {
    const envVars = await readEndToEndTestsEnv();
    const { aud, iss } = decodeTokenPayload(adminAccessToken);
    const now = Math.floor(Date.now() / 1000);
    const nonNumericUserId = 'notANumber';
    const accessToken = await signStoredTestToken(
      {
        aud,
        data: {
          user: {
            currentPermissions: {
              1: {
                id: 1,
                moduleName: 'coursePlatform',
                name: 'TestUpdateCourses',
                resourceContext: 'CoursePlatformCoursesEntityController',
                resources: ['update']
              }
            },
            id: nonNumericUserId
          },
          userId: nonNumericUserId
        },
        exp: now + 60,
        iat: now,
        iss
      },
      envVars.DOMAIN_IAM_JWT_ACCESS_SECRET,
      TestTokenType.Access
    );
    const { body, status } = await requestCoursesWithBody(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      accessToken,
      {
        body: {
          data: { name: 'Course that does not exist' },
          filters: { id: 999999 }
        },
        method: HttpMethod.PATCH,
        path: ''
      }
    );
    const cacheAuthClient = await connectToCacheAuth();
    await cacheAuthClient.del(
      `store-cache-auth:token:${nonNumericUserId}:${TestTokenType.Access}`
    );
    await cacheAuthClient.quit();
    expect(status).toEqual(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(body).not.toHaveProperty('result');
  });
  it('should update the jsonb categories of a tournament in the Postgres DB', async () => {
    const goMastersTournamentId = await findTournamentId(
      adminAccessToken,
      'Go Masters'
    );
    const updateResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments`,
      {
        body: JSON.stringify({
          data: { categories: ['go', 'online'] },
          filters: { id: goMastersTournamentId }
        }),
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(updateResponse.status).toEqual(HttpStatus.OK);
    const findOneResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments/item/${goMastersTournamentId}`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(findOneResponse.status).toEqual(HttpStatus.OK);
    const findOneBody: { result: TestTournament } =
      await findOneResponse.json();
    expect(findOneBody.result.categories).toEqual(['go', 'online']);
  });
  it('should update no tournaments in the Postgres DB when a filter is an empty list, and only the tournaments of the other branches of an $or that has an empty list', async () => {
    const goMastersTournamentId = await findTournamentId(
      adminAccessToken,
      'Go Masters'
    );
    const headers = {
      authorization: `Bearer ${adminAccessToken}`,
      'content-type': 'application/json'
    };
    const emptyListResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments`,
      {
        body: JSON.stringify({
          data: { categories: ['unmatched'] },
          filters: { id: [] }
        }),
        headers,
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(emptyListResponse.status).toEqual(HttpStatus.OK);
    const emptyListBody = await emptyListResponse.json();
    expect(emptyListBody.result.count).toEqual(0);
    const orResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments`,
      {
        body: JSON.stringify({
          data: { categories: ['go', 'online', 'board'] },
          filters: { $or: [{ id: [] }, { id: goMastersTournamentId }] }
        }),
        headers,
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    expect(orResponse.status).toEqual(HttpStatus.OK);
    const orBody = await orResponse.json();
    expect(orBody.result.count).toEqual(1);
    const findResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments?findAll=true`,
      { headers }
    );
    expect(findResponse.status).toEqual(HttpStatus.OK);
    const findBody: { result: { items: TestTournament[] } } =
      await findResponse.json();
    expect(findBody.result.items.length).toBeGreaterThan(1);
    for (const tournament of findBody.result.items) {
      expect(tournament.categories).not.toContain('unmatched');
    }
    const findOneResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/tournaments/item/${goMastersTournamentId}`,
      { headers }
    );
    const findOneBody: { result: TestTournament } =
      await findOneResponse.json();
    expect(findOneBody.result.categories).toEqual(['go', 'online', 'board']);
  });
  it("should update one student's rating of a course and return the updated rating", async () => {
    const user1Id = (
      await findUserByEmail(adminAccessToken, 'user1@node-c.com')
    ).id;
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseRatings`,
      {
        body: JSON.stringify({
          data: { rating: 3 },
          filters: { courseId: 2, userId: user1Id },
          returnData: true
        }),
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.PATCH.toUpperCase()
      }
    );
    const body: { result: { count: number; items: TestCourseRating[] } } =
      await response.json();
    expect(response.status).toEqual(HttpStatus.OK);
    expect(body.result.count).toEqual(1);
    expect(body.result.items).toEqual([
      expect.objectContaining({ courseId: 2, rating: 3, userId: user1Id })
    ]);
  });
});
