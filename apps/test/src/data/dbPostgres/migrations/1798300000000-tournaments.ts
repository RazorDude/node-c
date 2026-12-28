import { MigrationInterface, QueryRunner } from 'typeorm';

export class Tournaments1798300000000 implements MigrationInterface {
  name = 'Tournaments1798300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "courseTags"');
    await queryRunner.query(
      'CREATE TABLE "tournaments" ("createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "id" SERIAL NOT NULL, "categories" jsonb NOT NULL, "name" character varying NOT NULL, "rules" json NOT NULL, "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_tournaments_id" PRIMARY KEY ("id"))'
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX "UQ_tournaments_activeName" ON "tournaments" (lower("name")) WHERE "deletedAt" IS NULL'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "UQ_tournaments_activeName"');
    await queryRunner.query('DROP TABLE "tournaments"');
    await queryRunner.query(
      'CREATE TABLE "courseTags" ("createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "id" SERIAL NOT NULL, "metadata" jsonb NOT NULL, "name" character varying NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_courseTags_name" UNIQUE ("name"), CONSTRAINT "PK_courseTags_id" PRIMARY KEY ("id"))'
    );
  }
}
