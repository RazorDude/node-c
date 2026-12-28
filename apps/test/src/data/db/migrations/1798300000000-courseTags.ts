import { MigrationInterface, QueryRunner } from 'typeorm';

export class CourseTags1798300000000 implements MigrationInterface {
  name = 'CourseTags1798300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE `courseTags` (`createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `deletedAt` datetime(6) NULL, `id` int NOT NULL AUTO_INCREMENT, `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), `name` varchar(255) NOT NULL, UNIQUE INDEX `UQ_courseTags_name` (`name`), PRIMARY KEY (`id`)) ENGINE=InnoDB'
    );
    await queryRunner.query(
      'CREATE TABLE `courseTagAssignments` (`courseId` int NOT NULL, `tagId` int NOT NULL, INDEX `IDX_courseTagAssignments_courseId` (`courseId`), INDEX `IDX_courseTagAssignments_tagId` (`tagId`), PRIMARY KEY (`courseId`, `tagId`)) ENGINE=InnoDB'
    );
    await queryRunner.query(
      'ALTER TABLE `courseTagAssignments` ADD CONSTRAINT `FK_courseTagAssignments_courseId` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE'
    );
    await queryRunner.query(
      'ALTER TABLE `courseTagAssignments` ADD CONSTRAINT `FK_courseTagAssignments_tagId` FOREIGN KEY (`tagId`) REFERENCES `courseTags`(`id`) ON DELETE NO ACTION ON UPDATE NO ACTION'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `courseTagAssignments` DROP FOREIGN KEY `FK_courseTagAssignments_tagId`'
    );
    await queryRunner.query(
      'ALTER TABLE `courseTagAssignments` DROP FOREIGN KEY `FK_courseTagAssignments_courseId`'
    );
    await queryRunner.query('DROP TABLE `courseTagAssignments`');
    await queryRunner.query('DROP TABLE `courseTags`');
  }
}
