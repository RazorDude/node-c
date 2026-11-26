/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class EntityAuditLogsPermissions1795700000000 implements MigrationInterface {
  name = 'EntityAuditLogsPermissions1795700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        12,
        null,
        null,
        null,
        'coursePlatform',
        'AdminManageEntityAuditLogs',
        null,
        'CoursePlatformEntityAuditLogsEntityController',
        '["create", "delete", "find", "findOne", "update"]',
        null
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (1, 12);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
