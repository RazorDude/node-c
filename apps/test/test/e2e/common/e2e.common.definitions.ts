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

export interface TestUserWithAssignedCourses extends TestUser {
  assignedCourses: TestCourse[];
}

export interface TestUserWithRoles extends TestUser {
  assignedRoles: { id: number }[];
}

export interface TestUserWithPermissions extends TestUser {
  assignedRoles: { permissions: { resources: string[] | null }[] }[];
}

export interface TestCourseItemResponseBody {
  result: TestCourse;
}

export interface TestCourseListResponseBody {
  result: { items: TestCourse[] };
}

export interface TestCourseWithCourseType extends TestCourse {
  courseType: { name: string };
}

export interface TestCourseWithLessons extends TestCourse {
  lessons: { id: number }[];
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

// the decoded payload of a token issued by the IAM module
export interface TestTokenPayload {
  data: { userId: number | string };
  exp: number;
  iat: number;
  iss: string;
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
