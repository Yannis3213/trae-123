import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: 'http://localhost:3101' });
  app.setGlobalPrefix('api');
  await app.listen(8101);
}
bootstrap();
