/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserActivityPermissions1795700000007 implements MigrationInterface {
  name = 'UserActivityPermissions1795700000007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        18,
        null,
        null,
        null,
        'coursePlatform',
        'AdminGetUserLoginStatistics',
        null,
        'CoursePlatformUserLoginLogsEntityController',
        '["getStatistics"]',
        null,
        19,
        null,
        null,
        'query.filters.userId',
        'coursePlatform',
        'NonAdminGetOwnUserLoginStatistics',
        null,
        'CoursePlatformUserLoginLogsEntityController',
        '["getStatistics"]',
        'id',
        20,
        null,
        null,
        'query.filters.userId',
        'coursePlatform',
        'NonAdminFindOwnEntityAuditLogs',
        null,
        'CoursePlatformEntityAuditLogsEntityController',
        '["find"]',
        'id'
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (1, 18), (2, 19), (2, 20);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
