import { MigrationInterface, QueryRunner } from 'typeorm';

export class ForbiddenRelationFilterForNonAdmins1795700000001 implements MigrationInterface {
  name = 'ForbiddenRelationFilterForNonAdmins1795700000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // the filter key contains a dot (filters[courseType.name]), so it's escaped with $ to be treated as a single key
    await queryRunner.query(
      'UPDATE `permissions` SET `forbiddenInputData` = ? WHERE `id` = 3;',
      ['{ "query.filters.$courseType.name$": "/.*/" }']
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
