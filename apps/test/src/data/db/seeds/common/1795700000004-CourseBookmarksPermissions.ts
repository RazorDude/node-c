/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class CourseBookmarksPermissions1795700000004 implements MigrationInterface {
  name = 'CourseBookmarksPermissions1795700000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        14,
        null,
        null,
        null,
        'coursePlatform',
        'AdminManageCourseBookmarks',
        null,
        'CoursePlatformCourseBookmarksEntityController',
        '["bulkCreate", "create", "delete", "find", "update"]',
        null
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (1, 14);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
