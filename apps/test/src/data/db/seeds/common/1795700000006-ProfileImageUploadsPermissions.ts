/* oxlint-disable eslint/no-magic-numbers -- Seed data. */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProfileImageUploadsPermissions1795700000006 implements MigrationInterface {
  name = 'ProfileImageUploadsPermissions1795700000006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO `permissions` (`id`, `allowedInputData`, `forbiddenInputData`, `inputDataFieldName`, `moduleName`, `name`, `requiredStaticData`, `resourceContext`, `resources`, `userFieldName`) VALUES ' +
        '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);',
      [
        16,
        null,
        null,
        'body.data.userId',
        'coursePlatform',
        'CreateOwnProfileImageUploads',
        null,
        'CoursePlatformProfileImageUploadsEntityController',
        '["bulkCreate"]',
        'id',
        17,
        null,
        null,
        'body.filters.userId',
        'coursePlatform',
        'UpdateAndDeleteOwnProfileImageUploads',
        null,
        'CoursePlatformProfileImageUploadsEntityController',
        '["delete", "update"]',
        'id'
      ]
    );
    await queryRunner.query(
      'INSERT INTO `rolePermissions` (`roleId`, `permissionId`) VALUES (1, 16), (1, 17), (2, 16), (2, 17);'
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
