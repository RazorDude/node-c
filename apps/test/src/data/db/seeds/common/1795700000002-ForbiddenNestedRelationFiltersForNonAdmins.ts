import { MigrationInterface, QueryRunner } from 'typeorm';

export class ForbiddenNestedRelationFiltersForNonAdmins1795700000002 implements MigrationInterface {
  name = 'ForbiddenNestedRelationFiltersForNonAdmins1795700000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'UPDATE `permissions` SET `forbiddenInputData` = ? WHERE `id` = 3;',
      [
        '{ "query.filters.$courseType.name$": "/.*/", "query.filters.$lessons.lessonType.name$": "/.*/", "query.filters.$not.$courseType.name$": "/.*/" }'
      ]
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'UPDATE `permissions` SET `forbiddenInputData` = ? WHERE `id` = 3;',
      ['{ "query.filters.$courseType.name$": "/.*/" }']
    );
  }
}
