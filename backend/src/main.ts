import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: ['http://localhost:3104'],
    credentials: true,
  });
  await app.listen(8104);
  console.log('Application running on http://localhost:8104');
}
bootstrap();
