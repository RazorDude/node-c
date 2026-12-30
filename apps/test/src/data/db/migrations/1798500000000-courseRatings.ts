import { MigrationInterface, QueryRunner } from 'typeorm';

export class CourseRatings1798500000000 implements MigrationInterface {
  name = 'CourseRatings1798500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE `courseRatings` (`courseId` int NOT NULL, `createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `deletedAt` datetime(6) NULL, `rating` int NOT NULL, `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), `userId` int NOT NULL, INDEX `IDX_courseRatings_userId` (`userId`), PRIMARY KEY (`courseId`, `userId`)) ENGINE=InnoDB'
    );
    await queryRunner.query(
      'ALTER TABLE `courseRatings` ADD CONSTRAINT `FK_courseRatings_courseId` FOREIGN KEY (`courseId`) REFERENCES `courses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE'
    );
    await queryRunner.query(
      'ALTER TABLE `courseRatings` ADD CONSTRAINT `FK_courseRatings_userId` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `courseRatings` DROP FOREIGN KEY `FK_courseRatings_userId`'
    );
    await queryRunner.query(
      'ALTER TABLE `courseRatings` DROP FOREIGN KEY `FK_courseRatings_courseId`'
    );
    await queryRunner.query('DROP TABLE `courseRatings`');
  }
}
