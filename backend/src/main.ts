import 'reflect-metadata';
import { config } from 'dotenv';
import { NestFactory, Reflector } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from './app.module';
import { TransformInterceptor, HttpExceptionFilter, JwtAuthGuard, RolesGuard } from './common';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from './entities';

config();

function ensureDataDir() {
  const dbPath = process.env.DB_PATH || 'data/harvest.db';
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

async function bootstrap() {
  ensureDataDir();

  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3010',
    credentials: true,
  });

  app.setGlobalPrefix('api');

  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  app.useGlobalInterceptors(new TransformInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());

  const jwtService = app.get(JwtService);
  const reflector = app.get(Reflector);
  const userRepository = app.get(getRepositoryToken(User));

  app.useGlobalGuards(
    new JwtAuthGuard(jwtService, reflector, userRepository),
    new RolesGuard(reflector),
  );

  const port = parseInt(process.env.PORT || '8010', 10);
  await app.listen(port);
  console.log(`Server is running on http://localhost:${port}`);
}

bootstrap();
