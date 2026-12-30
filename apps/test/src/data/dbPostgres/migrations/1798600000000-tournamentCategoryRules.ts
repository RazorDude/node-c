import { MigrationInterface, QueryRunner } from 'typeorm';

export class TournamentCategoryRules1798600000000 implements MigrationInterface {
  name = 'TournamentCategoryRules1798600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // the clash with another tournament has no detail, because that tournament may be one that the user can't see
    await queryRunner.query(`CREATE FUNCTION "checkTournamentCategories"() RETURNS trigger AS $$
DECLARE
  "repeatedCategory" text;
BEGIN
  SELECT "category" INTO "repeatedCategory"
    FROM jsonb_array_elements_text(NEW."categories") AS "category"
    GROUP BY "category"
    HAVING count(*) > 1
    LIMIT 1;
  IF "repeatedCategory" IS NOT NULL THEN
    RAISE EXCEPTION 'The categories of a tournament must not repeat.'
      USING ERRCODE = 'unique_violation',
        DETAIL = format('Category (%s) repeats.', "repeatedCategory"),
        TABLE = TG_TABLE_NAME;
  END IF;
  IF NEW."deletedAt" IS NULL AND EXISTS (
    SELECT 1 FROM "tournaments"
      WHERE "id" <> NEW."id"
        AND "deletedAt" IS NULL
        AND "startsAt" = NEW."startsAt"
        AND "categories" ?| ARRAY(SELECT jsonb_array_elements_text(NEW."categories"))
  ) THEN
    RAISE EXCEPTION 'Active tournaments that share a category must not start at the same time.'
      USING ERRCODE = 'unique_violation', TABLE = TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql`);
    await queryRunner.query(
      'CREATE TRIGGER "TR_tournaments_checkCategories" BEFORE INSERT OR UPDATE ON "tournaments" FOR EACH ROW EXECUTE FUNCTION "checkTournamentCategories"()'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP TRIGGER "TR_tournaments_checkCategories" ON "tournaments"'
    );
    await queryRunner.query('DROP FUNCTION "checkTournamentCategories"()');
  }
}
