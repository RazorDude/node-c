/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class FreeCoursesByCourseTypeOnly1795700000003 implements MigrationInterface {
  name = 'FreeCoursesByCourseTypeOnly1795700000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `allowedOutputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        13,
        '{ "query.include": ["/^lessons(\\\\.lessonType)?$/", "courseType"] }',
        '{"result.items.createdAt": "/[0-9-.:TZ]/", "result.items.deletedAt": "/[0-9-.:TZ]/"}',
        null,
        null,
        'coursePlatform',
        'NonAdminFindFreeCoursesByCourseTypeOnly',
        '{ "inputData.query.filters": { "courseTypeId": "1" } }',
        'CoursePlatformCoursesEntityController',
        '["find"]',
        null
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (2, 13);'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DELETE FROM `rolePermissions` WHERE `permissionId` = 13;'
    );
    await queryRunner.query('DELETE FROM `permissions` WHERE `id` = 13;');
  }
}
