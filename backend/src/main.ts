import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: ['http://localhost:3107', 'http://127.0.0.1:3107'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: false,
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('K12补课申请管理系统')
    .setDescription('补课申请全流程管理系统API文档')
    .setVersion('1.0')
    .addTag('auth', '认证相关')
    .addTag('users', '用户管理')
    .addTag('applications', '补课申请')
    .addTag('process', '过程记录')
    .addTag('statistics', '统计分析')
    .addTag('warnings', '预警提醒')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  await app.listen(8107);
  console.log('Application is running on: http://localhost:8107');
  console.log('Swagger API文档: http://localhost:8107/api');
}
bootstrap();
