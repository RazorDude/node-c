/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import { HttpStatus } from '@nestjs/common';

import { HttpMethod } from '@node-c/core';

import { type Cluster, Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  TestCourse,
  TestCourseBookmark,
  TestRedisTopology,
  TestUserLoginLog
} from './common/e2e.common.definitions.js';
import {
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  REDIS_SENTINEL_MASTER_NAME,
  REDIS_TOPOLOGY_MODULE_CASES,
  connectToCacheHashmap,
  connectToRedisCluster,
  connectToRedisSentinel,
  deleteStoredCourseBookmarks,
  findAllCourseIds,
  findCourse,
  findCourseAuditLogs,
  findCourseTagId,
  findUserLoginLogs,
  getCourseBookmarksTTL,
  getRedisNodeList,
  getStoredCourseBookmarks,
  loginUser,
  readEndToEndTestsEnv,
  requestCourseBookmarks,
  requestCoursesWithBody,
  setStoredCourseBookmarks
} from './common/e2e.common.js';

describe('NodeC.Apps.Test.CoursePlatformDelegated - admin - delete', () => {
  const emptiedLibraryUserId = 999929;
  const keptLibraryUserId = 999930;
  const newUserId = 999922;
  const nonArrayUserId = 999927;
  const resetLibraryUserId = 999928;
  const userId = 999921;
  let adminAccessToken = '';
  let adminLoginLogs: TestUserLoginLog[] = [];
  let client: Redis;
  let clusterClient: Cluster;
  let sentinelClient: Redis;
  beforeAll(async () => {
    adminAccessToken = await loginUser('admin@node-c.com', 'AdminPassword');
    adminLoginLogs = await findUserLoginLogs(adminAccessToken);
    client = await connectToCacheHashmap();
    clusterClient = await connectToRedisCluster();
    sentinelClient = await connectToRedisSentinel();
  });
  afterAll(async () => {
    await deleteStoredCourseBookmarks(client, [
      emptiedLibraryUserId,
      keptLibraryUserId,
      newUserId,
      nonArrayUserId,
      resetLibraryUserId,
      userId
    ]);
    client.disconnect();
    clusterClient.disconnect();
    sentinelClient.disconnect();
  });
  // before the course deletes, since deleting the bookmarked courses removes them from the libraries
  it('should find the bookmarks of a user in the nested container', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseBookmarks?findAll=true&filters[userId]=${userId}`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody: { result: { items: TestCourseBookmark[] } } =
      await response.json();
    expect(responseBody.result.items).toEqual([
      { courseId: 1, label: 'Basics', userId },
      { courseId: 2, label: 'Advanced topics', userId }
    ]);
  });
  it('should delete a bookmark, keeping the other bookmarks, the other data and the TTL', async () => {
    const { body, status } = await requestCourseBookmarks<{
      result: { count: number };
    }>(adminAccessToken, {
      body: { filters: { courseId: 2, userId } },
      method: HttpMethod.DELETE,
      path: ''
    });
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result.count).toEqual(1);
    expect(await getStoredCourseBookmarks(client, userId)).toEqual({
      library: {
        bookmarks: [{ courseId: 1, label: 'Basics', userId }],
        lastOpenedCourseId: 1
      },
      userId
    });
    expect(await getCourseBookmarksTTL(client, userId)).toBeGreaterThan(3500);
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
  it('should throw an error when trying to delete login logs of the admin user (not implemented for ClickHouse)', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { datetime: adminLoginLogs[0].datetime }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    const responseBody = await response.json();
    expect(response.status).toEqual(400);
    expect(responseBody).toHaveProperty('error');
    expect(responseBody.error).toEqual(
      'Method ClickHouseSelectQueryBuilder.delete not implemented.'
    );
    expect(responseBody).toHaveProperty('statusCode');
    expect(responseBody.statusCode).toEqual(400);
    const dataPostDelete = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/userLoginLogs?findAll=true&orderBy[datetime]=asc`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.GET
      }
    );
    const dataPostDeleteBody = await dataPostDelete.json();
    expect(dataPostDeleteBody.result.items).toEqual(adminLoginLogs);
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
  it('should not delete any courses in the DB when filtering by an empty list of relation ids and a name that no course has', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courses`,
      {
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          filters: { 'courseType.id': [], name: 'No such course' }
        }),
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody.result.count).toEqual(0);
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
  it('should write an audit log entry for each course delete request, with the deleted items count and the filters', async () => {
    const auditLogs = await findCourseAuditLogs(
      adminAccessToken,
      '999999',
      'delete'
    );
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].dataBefore).toEqual({ count: 0 });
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
  it('should throw an error when deleting a bookmark from a stored value without an array at the nested object container path', async () => {
    const storedValue = {
      library: { bookmarks: { courseId: 1, userId: nonArrayUserId } }
    };
    await setStoredCourseBookmarks(client, nonArrayUserId, storedValue);
    const { body, status } = await requestCourseBookmarks<{ error: string }>(
      adminAccessToken,
      {
        body: { filters: { courseId: 1, userId: nonArrayUserId } },
        method: HttpMethod.DELETE,
        path: ''
      }
    );
    expect(status).toEqual(HttpStatus.BAD_REQUEST);
    expect(body.error).toEqual(
      "[RedisEntityRepositoryServicecourseBookmark][Delete Error]: The value at library.bookmarks isn't an array."
    );
    expect(await getStoredCourseBookmarks(client, nonArrayUserId)).toEqual(
      storedValue
    );
  });
  it('should reset, clean up and drop the libraries of the users in one transaction when deleting courses with operator filters', async () => {
    const courseIds: number[] = [];
    const courseNames = ['Library course A', 'Library course B', 'Kept course'];
    for (const name of courseNames) {
      const { body, status } = await requestCoursesWithBody<{
        result: TestCourse;
      }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
        body: { data: { courseTypeId: 1, name } },
        method: HttpMethod.POST,
        path: ''
      });
      expect(status).toEqual(HttpStatus.CREATED);
      courseIds.push(body.result.id);
    }
    const [deletedCourseIdA, deletedCourseIdB, keptCourseId] = courseIds;
    await setStoredCourseBookmarks(client, resetLibraryUserId, {
      library: {
        bookmarks: [
          { courseId: keptCourseId, userId: resetLibraryUserId },
          { courseId: deletedCourseIdA, userId: resetLibraryUserId }
        ],
        lastOpenedCourseId: deletedCourseIdA
      },
      userId: resetLibraryUserId
    });
    await setStoredCourseBookmarks(client, emptiedLibraryUserId, {
      library: {
        bookmarks: [
          { courseId: deletedCourseIdA, userId: emptiedLibraryUserId },
          { courseId: deletedCourseIdB, userId: emptiedLibraryUserId }
        ]
      },
      userId: emptiedLibraryUserId
    });
    await setStoredCourseBookmarks(client, keptLibraryUserId, {
      library: {
        bookmarks: [
          { courseId: deletedCourseIdB, userId: keptLibraryUserId },
          { courseId: keptCourseId, userId: keptLibraryUserId }
        ],
        lastOpenedCourseId: keptCourseId
      },
      userId: keptLibraryUserId
    });
    const { body, status } = await requestCoursesWithBody<{
      result: { count: number };
    }>(BASE_URL_COURSE_PLATFORM_DELEGATED, adminAccessToken, {
      body: { filters: { name: { $like: 'Library course %' } } },
      method: HttpMethod.DELETE,
      path: ''
    });
    expect(status).toEqual(HttpStatus.OK);
    expect(body.result.count).toEqual(2);
    expect(
      await getStoredCourseBookmarks(client, resetLibraryUserId)
    ).toBeNull();
    expect(
      await getStoredCourseBookmarks(client, emptiedLibraryUserId)
    ).toBeNull();
    expect(await getStoredCourseBookmarks(client, keptLibraryUserId)).toEqual({
      library: {
        bookmarks: [{ courseId: keptCourseId, userId: keptLibraryUserId }],
        lastOpenedCourseId: keptCourseId
      },
      userId: keptLibraryUserId
    });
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
  it('should soft delete a course tag in the Postgres DB, so that it is no longer found', async () => {
    const advancedCourseTagId = await findCourseTagId(
      adminAccessToken,
      'advanced'
    );
    const beginnerCourseTagId = await findCourseTagId(
      adminAccessToken,
      'beginner'
    );
    const deleteResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseTags`,
      {
        body: JSON.stringify({ filters: { id: beginnerCourseTagId } }),
        headers: {
          authorization: `Bearer ${adminAccessToken}`,
          'content-type': 'application/json'
        },
        method: HttpMethod.DELETE.toUpperCase()
      }
    );
    expect(deleteResponse.status).toEqual(HttpStatus.OK);
    const deleteBody = await deleteResponse.json();
    expect(deleteBody.result.count).toEqual(1);
    const findResponse = await fetch(
      `${BASE_URL_COURSE_PLATFORM_DELEGATED}/courseTags?findAll=true`,
      { headers: { authorization: `Bearer ${adminAccessToken}` } }
    );
    expect(findResponse.status).toEqual(HttpStatus.OK);
    const findBody = await findResponse.json();
    expect(findBody.result.items).toEqual([
      expect.objectContaining({ id: advancedCourseTagId })
    ]);
  });
});
