import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { resolve } from 'path';

export const databaseConfig: TypeOrmModuleOptions = {
  type: 'better-sqlite3',
  database: resolve(process.cwd(), 'data', 'livestock.db'),
  entities: [resolve(__dirname, '..', '**', '*.entity{.ts,.js}')],
  synchronize: true,
  logging: ['error', 'warn'],
  migrationsRun: false,
  prepareDatabase: (db) => {
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  },
};

export default databaseConfig;
