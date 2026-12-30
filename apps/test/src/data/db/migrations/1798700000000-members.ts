import { MigrationInterface, QueryRunner } from 'typeorm';

export class Members1798700000000 implements MigrationInterface {
  name = 'Members1798700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE TABLE `members` (`createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `deletedAt` datetime(6) NULL, `email` varchar(255) NOT NULL, `firstName` varchar(255) NOT NULL, `lastName` varchar(255) NOT NULL, `password` varchar(255) NOT NULL, `roleId` int NOT NULL, `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX `IDX_members_roleId` (`roleId`), PRIMARY KEY (`email`)) ENGINE=InnoDB'
    );
    await queryRunner.query(
      'ALTER TABLE `members` ADD CONSTRAINT `FK_members_roleId` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `members` DROP FOREIGN KEY `FK_members_roleId`'
    );
    await queryRunner.query('DROP TABLE `members`');
  }
}
