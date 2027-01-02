import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserRoles1798900300000 implements MigrationInterface {
  name = 'AddUserRoles1798900300000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE user_role AS ENUM ('passenger', 'admin', 'checker')`,
    );
    await queryRunner.query(
      `ALTER TABLE users ADD COLUMN role user_role NOT NULL DEFAULT 'passenger'`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE users DROP COLUMN role');
    await queryRunner.query('DROP TYPE user_role');
  }
}
