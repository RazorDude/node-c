import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserWithoutIdToken1795510000003 implements MigrationInterface {
  name = 'UserWithoutIdToken1795510000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO "users" ("email", "name") VALUES (?, ?);',
      ['oktanoidtoken@node-c.com', 'Okta No Id Token']
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DELETE FROM "users" WHERE "email" = \'oktanoidtoken@node-c.com\';'
    );
  }
}
