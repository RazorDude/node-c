import { MigrationInterface, QueryRunner } from 'typeorm';

export class UsersMFATOTP1796000000000 implements MigrationInterface {
  name = 'UsersMFATOTP1796000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `users` ADD `mfaTOTPLastUsedStep` int NULL, ' +
        'ADD `mfaTOTPRecoveryCodes` text NULL, ADD `mfaTOTPSecret` varchar(255) NULL'
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `users` DROP COLUMN `mfaTOTPLastUsedStep`, ' +
        'DROP COLUMN `mfaTOTPRecoveryCodes`, DROP COLUMN `mfaTOTPSecret`'
    );
  }
}
