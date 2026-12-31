/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class CourseSupportFindUsersWithDeletedCourses1798900000001 implements MigrationInterface {
  name = 'CourseSupportFindUsersWithDeletedCourses1798900000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        36,
        null,
        null,
        null,
        'coursePlatform',
        'SupportFindUsersWithDeletedCourses',
        null,
        'CoursePlatformUsersEntityController',
        '["find"]',
        null
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (4, 36);'
    );
    await queryRunner.query(
      'UPDATE `permissions` SET `forbiddenInputData` = JSON_SET(COALESCE(`forbiddenInputData`, JSON_OBJECT()), \'$."query.withDeleted"\', ?, \'$."query.withDeletedPerRelation"\', ?) WHERE `id` = 6;',
      ['/.*/', '/.*/']
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
