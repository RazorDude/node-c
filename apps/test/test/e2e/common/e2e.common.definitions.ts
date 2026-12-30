import { type GenericObject } from '@node-c/core';

import { DataCacheHashmapUserTournamentsProgressStatus } from '../../../src/data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.definitions.js';

export interface TestCourse {
  categoryId: number | null;
  courseTypeId: number;
  createdAt?: string;
  deletedAt?: string | null;
  id: number;
  name: string;
  updatedAt?: string;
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

export interface TestCourseRating {
  courseId: number;
  createdAt?: string;
  deletedAt?: string | null;
  rating: number;
  updatedAt?: string;
  userId: number;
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
  requestId: string | null;
  source: string | null;
  userId: number | string | null;
}

export interface TestMember {
  email: string;
  firstName: string;
  lastName: string;
  password?: string;
  roleId: number;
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

export interface TestProfileImageUpload {
  contentType: string;
  id: string;
  name: string;
  status: string;
  userId: number;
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

export interface TestTournament {
  categories: string[];
  createdAt?: string;
  deletedAt?: string | null;
  id: number;
  name: string;
  rules: GenericObject;
  startsAt: string;
  updatedAt?: string;
}

export interface TestUser {
  email: string;
  firstName: string;
  id: number;
  lastName: string;
  phoneNumber: string | null;
  profileImageKey: string | null;
}

export interface TestUserCourseProgress {
  courseId: number;
  progress: number;
  userId: number;
}

// userId is a 64-bit integer in ClickHouse, so it may be returned as a string
export interface TestUserLoginLog {
  datetime: string;
  deletedAt: string | null;
  durationInSeconds: number;
  mfaUsed: boolean;
  requestId: string | null;
  userId: number | string;
}

export interface TestUserLoginStatistics {
  averageDurationInSeconds: number | null;
  loginCount: number;
  mfaLoginCount: number;
}

export interface TestUserTournamentProgress {
  progress: number;
  status: DataCacheHashmapUserTournamentsProgressStatus;
  tournamentId: number;
  userId: number;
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
