/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class CourseTagsPermissions1795700000005 implements MigrationInterface {
  name = 'CourseTagsPermissions1795700000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        15,
        null,
        null,
        null,
        'coursePlatform',
        'AdminManageCourseTags',
        null,
        'CoursePlatformCourseTagsEntityController',
        '["create", "delete", "find", "findOne", "update"]',
        null
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (1, 15);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
