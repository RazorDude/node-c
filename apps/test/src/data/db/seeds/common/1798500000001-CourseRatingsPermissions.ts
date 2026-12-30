/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class CourseRatingsPermissions1798500000001 implements MigrationInterface {
  name = 'CourseRatingsPermissions1798500000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        29,
        null,
        null,
        null,
        'coursePlatform',
        'AdminManageCourseRatings',
        null,
        'CoursePlatformCourseRatingsEntityController',
        '["count", "create", "delete", "find", "update"]',
        null,
        30,
        null,
        null,
        null,
        'coursePlatform',
        'NonAdminFindCourseRatings',
        null,
        'CoursePlatformCourseRatingsEntityController',
        '["count", "find"]',
        null,
        31,
        null,
        null,
        'body.data.userId',
        'coursePlatform',
        'NonAdminRateCourses',
        null,
        'CoursePlatformCourseRatingsEntityController',
        '["create"]',
        'id',
        32,
        null,
        null,
        'body.filters.userId',
        'coursePlatform',
        'NonAdminChangeOwnCourseRatings',
        null,
        'CoursePlatformCourseRatingsEntityController',
        '["delete", "update"]',
        'id'
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (1, 29), (2, 30), (2, 31), (2, 32);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
