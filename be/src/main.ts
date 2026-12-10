
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { ApiResponseInterceptor } from './common/api-response.interceptor';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/api-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  // Graceful shutdown
  app.enableShutdownHooks();

  // API prefix
  app.setGlobalPrefix('api/v1');

  // CORS configuration
  const frontendOrigin = config.get<string>('FRONTEND_ORIGIN');

  app.enableCors({
    origin: frontendOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // Global validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalInterceptors(new ApiResponseInterceptor());

  // Railway PORT
  const port = Number(config.get('PORT', 3000));

  await app.listen(port, '0.0.0.0');

  console.log(`Application running on port ${port}`);
}

void bootstrap();
