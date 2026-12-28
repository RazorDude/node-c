import { MigrationInterface, QueryRunner } from 'typeorm';

export class StandaloneUserOnlyInAuthMock1795510000005 implements MigrationInterface {
  name = 'StandaloneUserOnlyInAuthMock1795510000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO "users" ("email", "name") VALUES (?, ?);',
      ['oktaonlystandalone@node-c.com', 'Okta Standalone']
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DELETE FROM "users" WHERE "email" = \'oktaonlystandalone@node-c.com\';'
    );
  }
}
