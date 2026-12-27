import { type GenericObject } from '@node-c/core';

export interface TestCourse {
  categoryId: number | null;
  courseTypeId: number;
  createdAt?: string;
  deletedAt?: string | null;
  id: number;
  name: string;
  updatedAt?: string;
}

export interface TestCourseBookmark {
  courseId: number;
  label?: string;
  userId: number;
}

export interface TestCourseItemResponseBody {
  result: TestCourse;
}

export interface TestCourseListResponseBody {
  result: { items: TestCourse[] };
}

export interface TestCoursePageResponseBody {
  result: {
    items: TestCourse[];
    more: boolean;
    page: number;
    perPage: number;
    totalCount: number;
  };
}

export interface TestCourseWithCourseType extends TestCourse {
  courseType: { name: string };
}

export interface TestCourseWithLessons extends TestCourse {
  lessons: { id: number; name: string }[];
}

export interface TestEntityAuditLog {
  action: string;
  dataAfter: GenericObject;
  dataBefore: GenericObject;
  datetime: string;
  entityName: string;
  entityPrimaryKeyValue: string;
  entityPrimaryKeysAdditionalData: GenericObject;
  id: string;
}

export interface TestRedisModuleCase {
  dataServiceName: string;
  expectedStoreSummary: Omit<TestRedisStoreSummary, 'courseCount'>;
  storeKeyPrefix: string;
  topology: TestRedisTopology;
  useHashmap: boolean;
}

export interface TestRedisStoreSummary {
  courseCount: number;
  coursesExpire: boolean;
  nodesWithCourses: number;
}

export enum TestRedisTopology {
  Cluster = 'cluster',
  Sentinel = 'sentinel'
}

export interface TestRequest {
  body?: object;
  method: string;
  path: string;
}

export interface TestRouteRequest {
  body: object;
  method: string;
  methodName: string;
  path: string;
}

export interface TestStartupVariantResult {
  exitCode: number | null;
  output: string;
}

export interface TestStoredToken {
  createdAt?: string;
  token: string;
  type: TestTokenType;
  userId: string;
}

// the decoded payload of a token issued by the IAM module
export interface TestTokenPayload {
  aud: string;
  data: GenericObject & { userId: number | string };
  exp: number;
  iat: number;
  iss: string;
}

export enum TestTokenType {
  Access = 'access',
  Id = 'id',
  Refresh = 'refresh'
}

export interface TestUser {
  email: string;
  firstName: string;
  id: number;
  lastName: string;
}

// userId is a 64-bit integer in ClickHouse, so it may be returned as a string
export interface TestUserLoginLog {
  datetime: string;
  userId: number | string;
}

export interface TestUserWithAssignedCourses extends TestUser {
  assignedCourses: TestCourse[];
}

export interface TestUserWithPermissions extends TestUser {
  assignedRoles: { permissions: { resources: string[] | null }[] }[];
}

export interface TestUserWithRoles extends TestUser {
  assignedRoles: { id: number }[];
}
