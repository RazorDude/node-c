/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserCourseProgressPermissions1798600000001 implements MigrationInterface {
  name = 'UserCourseProgressPermissions1798600000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        33,
        null,
        null,
        null,
        'coursePlatform',
        'AdminManageUserCourseProgress',
        null,
        'CoursePlatformUserCourseProgressEntityController',
        '["bulkCreate", "find"]',
        null
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (1, 33);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
