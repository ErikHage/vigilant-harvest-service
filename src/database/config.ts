import { MysqlConnectionSettings } from '@feral-auth/persistence-tools/database';

/** Where the database is, for the migrations and the queries alike. */
export function getConnectionSettings(): MysqlConnectionSettings {
  return {
    host: process.env.MYSQL_HOST,
    user: process.env.MYSQL_RW_USER,
    password: process.env.MYSQL_RW_PASSWORD,
    database: process.env.MYSQL_DATABASE,
  };
}
