/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class TournamentsPermissions1795700000008 implements MigrationInterface {
  name = 'TournamentsPermissions1795700000008';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        21,
        null,
        null,
        null,
        'coursePlatform',
        'AdminManageTournaments',
        null,
        'CoursePlatformTournamentsEntityController',
        '["create", "delete", "find", "findJoined", "findOne", "update"]',
        null,
        22,
        null,
        null,
        null,
        'coursePlatform',
        'NonAdminFindTournaments',
        null,
        'CoursePlatformTournamentsEntityController',
        '["find", "findOne"]',
        null,
        27,
        null,
        null,
        'query.filters.userId',
        'coursePlatform',
        'NonAdminFindOwnJoinedTournaments',
        null,
        'CoursePlatformTournamentsEntityController',
        '["findJoined"]',
        'id'
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (1, 21), (2, 22), (2, 27);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
