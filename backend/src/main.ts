import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

const PORT = 3004;
const CORS_WHITELIST = [
  'http://localhost:8004',
  'http://127.0.0.1:8004',
  'http://localhost:3004',
  'http://127.0.0.1:3004',
];

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: false });

  app.use(helmet());
  app.use(cookieParser());

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || CORS_WHITELIST.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} 不在 CORS 白名单中`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
    exposedHeaders: ['Content-Disposition'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
      validationError: { target: false },
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('客服呼叫中心-月底集中处理知识修订单 API')
    .setDescription('知识修订单登记、过程核验、复核归档主流程与批量处理接口')
    .setVersion('1.0.0')
    .addBearerAuth()
    .addTag('auth', '认证登录')
    .addTag('orders', '知识修订单')
    .addTag('audit', '审计轨迹')
    .addTag('queue', '月底队列')
    .addTag('stats', '统计概览')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document, { swaggerOptions: { persistAuthorization: true } });

  await app.listen(PORT);
  console.log(`[KRC BACKEND] Running on http://localhost:${PORT}`);
  console.log(`[KRC BACKEND] Swagger: http://localhost:${PORT}/api`);
  console.log(`[KRC BACKEND] CORS 白名单: ${CORS_WHITELIST.join(', ')}`);
}

bootstrap();

export { PORT, CORS_WHITELIST };
