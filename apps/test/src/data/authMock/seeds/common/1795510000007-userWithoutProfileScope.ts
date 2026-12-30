import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserWithoutProfileScope1795510000007 implements MigrationInterface {
  name = 'UserWithoutProfileScope1795510000007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO "users" ("email", "name") VALUES (?, ?);',
      ['oktanoprofile@node-c.com', 'Okta No Profile']
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DELETE FROM "users" WHERE "email" = \'oktanoprofile@node-c.com\';'
    );
  }
}
