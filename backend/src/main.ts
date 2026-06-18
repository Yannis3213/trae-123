import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, BadRequestException } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { ApplicationService } from './modules/application/application.service';

const PORT = 8002;
const CORS_WHITELIST = [
  'http://localhost:3002',
  'http://127.0.0.1:3002',
  'http://localhost:8002',
  'http://127.0.0.1:8002',
];

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: true });

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || CORS_WHITELIST.includes(origin)) {
        callback(null, true);
      } else {
        callback(new BadRequestException(`CORS 禁止该来源: ${origin}`), false);
      }
    },
    credentials: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
    maxAge: 86400,
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: false,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('畜牧养殖场-批量导入后校验出栏申请单系统')
    .setDescription('出栏申请单主路径：出栏申请 → 检疫确认 → 销售交接。责任链：饲养员建单 → 兽医主管推进 → 场长复核。')
    .setVersion('1.0.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'JWT')
    .addServer(`http://localhost:${PORT}/api`, '本地开发环境')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      defaultModelsExpandDepth: -1,
      docExpansion: 'list',
      filter: true,
      showRequestDuration: true,
    },
  });

  const applicationService = app.get(ApplicationService);
  setInterval(async () => {
    try {
      await applicationService.markOverdueIfNeeded();
    } catch (e) {
      // ignore scheduled task errors
    }
  }, 60 * 60 * 1000);

  await app.listen(PORT);
  console.log(`
╔══════════════════════════════════════════════════════════════════╗
║           畜牧养殖场-批量导入后校验出栏申请单系统                  ║
╠══════════════════════════════════════════════════════════════════╣
║  后端服务:  http://localhost:${PORT}                              ║
║  接口前缀:  http://localhost:${PORT}/api                          ║
║  文档地址:  http://localhost:${PORT}/api/docs                     ║
╠══════════════════════════════════════════════════════════════════╣
║  CORS 白名单: ${CORS_WHITELIST.join(', ')}     ║
║  端口: ${PORT} / 前端: 3002                                       ║
╚══════════════════════════════════════════════════════════════════╝
  `);
}

bootstrap();
