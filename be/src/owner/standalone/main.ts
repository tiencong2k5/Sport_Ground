import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ApiExceptionFilter } from '../../common/api-exception.filter';
import { OwnerStandaloneModule } from './owner-standalone.module';

async function bootstrap() {
  const app = await NestFactory.create(OwnerStandaloneModule);
  app.enableShutdownHooks();
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  const origin = process.env.OWNER_FRONTEND_ORIGIN;
  if (origin) app.enableCors({ origin, allowedHeaders: ['Content-Type', 'Authorization'] });
  const port = Number(process.env.OWNER_PORT ?? '3012');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid OWNER_PORT');
  await app.listen(port, process.env.OWNER_BIND ?? '127.0.0.1');
}
void bootstrap();
