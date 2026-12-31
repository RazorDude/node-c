/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class CourseTagsNonAdminAndUser2Course1798800000001 implements MigrationInterface {
  name = 'CourseTagsNonAdminAndUser2Course1798800000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `userAssignedCourses` (`courseId`, `userId`) VALUES (2, 4);'
    );
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        35,
        '{ "query.include": ["courses"] }',
        null,
        'query.filters.$courses.courseTypeId$',
        'coursePlatform',
        'NonAdminFindCourseTagsByAssignedCourseTypes',
        null,
        'CoursePlatformCourseTagsEntityController',
        '["find"]',
        'assignedCourses.courseTypeId'
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (2, 35);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
