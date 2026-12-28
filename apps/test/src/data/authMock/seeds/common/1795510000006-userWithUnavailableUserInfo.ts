import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserWithUnavailableUserInfo1795510000006 implements MigrationInterface {
  name = 'UserWithUnavailableUserInfo1795510000006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO "users" ("email", "name") VALUES (?, ?);',
      ['oktauserinfounavailable@node-c.com', 'Okta Unavailable']
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DELETE FROM "users" WHERE "email" = \'oktauserinfounavailable@node-c.com\';'
    );
  }
}
