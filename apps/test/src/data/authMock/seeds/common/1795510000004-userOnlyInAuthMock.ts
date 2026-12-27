import { MigrationInterface, QueryRunner } from 'typeorm';

// no login creates this user in the main DB, since only the generic OAuth2 login uses it, and it can't create users
export class UserOnlyInAuthMock1795510000004 implements MigrationInterface {
  name = 'UserOnlyInAuthMock1795510000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO "users" ("email", "name") VALUES (?, ?);',
      ['oauth2only@node-c.com', 'OAuth2 Only']
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DELETE FROM "users" WHERE "email" = \'oauth2only@node-c.com\';'
    );
  }
}
