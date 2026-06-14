import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import * as path from 'path';

export const databaseConfig: TypeOrmModuleOptions = {
  type: 'sqlite',
  database: path.resolve(process.cwd(), 'data', 'gov-cert.db'),
  entities: [path.join(__dirname, '..', '**', '*.entity.{ts,js}')],
  synchronize: true,
  logging: false,
};
