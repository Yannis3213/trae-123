import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import cors from 'cors';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  app.use(
    cors({
      origin: ['http://localhost:8009', 'http://127.0.0.1:8009'],
      credentials: true,
    }),
  );

  app.setGlobalPrefix('api');

  await app.listen(3009);
  console.log('[后端] 职业技能学校证书申请单系统已启动: http://localhost:3009/api');
}

bootstrap();
