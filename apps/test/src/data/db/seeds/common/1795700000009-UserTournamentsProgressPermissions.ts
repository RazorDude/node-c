/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserTournamentsProgressPermissions1795700000009 implements MigrationInterface {
  name = 'UserTournamentsProgressPermissions1795700000009';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        23,
        null,
        null,
        null,
        'coursePlatform',
        'AdminManageUserTournamentsProgress',
        null,
        'CoursePlatformUserTournamentsProgressEntityController',
        '["bulkCreate", "count", "create", "delete", "find", "update"]',
        null,
        24,
        null,
        null,
        'query.filters.userId',
        'coursePlatform',
        'NonAdminFindOwnUserTournamentsProgress',
        null,
        'CoursePlatformUserTournamentsProgressEntityController',
        '["count", "find"]',
        'id',
        25,
        null,
        null,
        'body.data.userId',
        'coursePlatform',
        'NonAdminJoinTournaments',
        null,
        'CoursePlatformUserTournamentsProgressEntityController',
        '["bulkCreate", "create"]',
        'id',
        26,
        null,
        null,
        'body.filters.userId',
        'coursePlatform',
        'NonAdminChangeOwnUserTournamentsProgress',
        null,
        'CoursePlatformUserTournamentsProgressEntityController',
        '["delete", "update"]',
        'id'
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (1, 23), (2, 24), (2, 25), (2, 26);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
