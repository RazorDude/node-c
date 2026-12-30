/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class CourseSupport1798400000001 implements MigrationInterface {
  name = 'CourseSupport1798400000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "INSERT INTO `roles` (`id`, `isActive`, `isEditable`, `name`) VALUES (4, 1, 1, 'CourseSupport');"
    );
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        28,
        null,
        null,
        null,
        'coursePlatform',
        'SupportFindCoursesWithDeleted',
        null,
        'CoursePlatformCoursesEntityController',
        '["find"]',
        null
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (4, 28);'
    );
    await queryRunner.query(
      'UPDATE `permissions` SET `forbiddenInputData` = JSON_SET(COALESCE(`forbiddenInputData`, JSON_OBJECT()), \'$."query.withDeleted"\', ?) WHERE `id` IN (1, 3, 5, 11, 13);',
      ['/.*/']
    );
    await queryRunner.query(
      'INSERT INTO `users` (`id`, `accountStatusId`, `email`, `firstName`, `hasTakenIntro`, `isVerified`, `lastName`, `mfaIsEnabled`, `password`, `phoneNumber`, `profileImageKey`) VALUES ' +
        // SupportPassword1
        "(6, 1, 'support@node-c.com', 'Course', 1, 1, 'Support', 0, 'f3083aea520da399e49d77a4f503e65b2c7c762ab0effb368923bbac10d33a0e', null, null);"
    );
    await queryRunner.query(
      'INSERT INTO `userAssignedRoles` (`roleId`, `userId`) VALUES (4, 6);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
