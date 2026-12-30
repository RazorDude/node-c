import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserLoginLogsAdminOnlyOptions1798400000002 implements MigrationInterface {
  name = 'UserLoginLogsAdminOnlyOptions1798400000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'UPDATE `permissions` SET `forbiddenInputData` = JSON_SET(COALESCE(`forbiddenInputData`, JSON_OBJECT()), \'$."query.withDeleted"\', ?) WHERE `id` = 8;',
      ['/.*/']
    );
    await queryRunner.query(
      'UPDATE `permissions` SET `forbiddenInputData` = JSON_SET(COALESCE(`forbiddenInputData`, JSON_OBJECT()), \'$."body.softDelete"\', ?, \'$."query.withDeleted"\', ?) WHERE `id` = 9;',
      ['/.*/', '/.*/']
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
