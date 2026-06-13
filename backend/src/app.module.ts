import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { ApplicationsModule } from './modules/applications/applications.module';
import { ProcessModule } from './modules/process/process.module';
import { StatisticsModule } from './modules/statistics/statistics.module';
import { WarningsModule } from './modules/warnings/warnings.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DatabaseModule,
    AuthModule,
    UsersModule,
    ApplicationsModule,
    ProcessModule,
    StatisticsModule,
    WarningsModule,
  ],
})
export class AppModule {}
