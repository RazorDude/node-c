import { MigrationInterface, QueryRunner } from 'typeorm';

// the SSO app creates these users in the main DB on their first Okta login; the token responses of the last four are
// changed by DomainAuthMockOAuth2Service.tokenResponseOverrides
export class UsersNotInMainDB1795510000002 implements MigrationInterface {
  name = 'UsersNotInMainDB1795510000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'INSERT INTO "users" ("email", "name") VALUES (?, ?), (?, ?), (?, ?), (?, ?), (?, ?);',
      [
        'oktaonly@node-c.com',
        'Okta Only',
        'oktanoaccesstoken@node-c.com',
        'Okta No Access Token',
        'oktanorefreshtoken@node-c.com',
        'Okta No Refresh Token',
        'oktaotheraudience@node-c.com',
        'Okta Other Audience',
        'oktashortlived@node-c.com',
        'Okta Short Lived'
      ]
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DELETE FROM "users" WHERE "email" LIKE \'okta%@node-c.com\';'
    );
  }
}
