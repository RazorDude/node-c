/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class Members1798700000001 implements MigrationInterface {
  name = 'Members1798700000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "INSERT INTO `roles` (`id`, `isActive`, `isEditable`, `name`) VALUES (5, 1, 1, 'Member');"
    );
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        34,
        null,
        null,
        'query.filters.email',
        'coursePlatformMembers',
        'MemberFindOwnData',
        null,
        'CoursePlatformMembersEntityController',
        '["find"]',
        'email'
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (5, 34);'
    );
    await queryRunner.query(
      'INSERT INTO `members` (`email`, `firstName`, `lastName`, `password`, `roleId`) VALUES ' +
        "('member0@node-c.com', 'Member', 'Zero', '3f6cdef9ab48a3765550fb4825d047aa1964b73ab37ff95eeff8842abc43fb91', 5), " +
        "('member1@node-c.com', 'Member', 'One', 'f6ae69dd063e73f3b32220dc45d421840ef2768588d1f9beda5ed572829f66b3', 5);"
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
