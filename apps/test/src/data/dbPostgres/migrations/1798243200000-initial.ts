import { MigrationInterface, QueryRunner } from 'typeorm';

export class Initial1798243200000 implements MigrationInterface {
  name = 'Initial1798243200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE "courseTags" ("createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "id" SERIAL NOT NULL, "metadata" jsonb NOT NULL, "name" character varying NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_courseTags_name" UNIQUE ("name"), CONSTRAINT "PK_courseTags_id" PRIMARY KEY ("id"))'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "courseTags"');
  }
}
