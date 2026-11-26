import { MigrationInterface, QueryRunner } from 'typeorm';

// the SSO app creates this user in the main DB on the first Okta login
export class UserNotInMainDB1795510000002 implements MigrationInterface {
  name = 'UserNotInMainDB1795510000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO "users" ("email", "name") VALUES (?, ?);',
      ['oktaonly@node-c.com', 'Okta Only']
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DELETE FROM "users" WHERE "email" = \'oktaonly@node-c.com\';'
    );
  }
}
