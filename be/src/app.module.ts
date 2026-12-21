import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { resolve } from 'node:path';
import * as Joi from 'joi';
import { AuthModule } from './auth/auth.module';
import { BookingsModule } from './bookings/bookings.module';
import { FieldsModule } from './fields/fields.module';
import { HealthModule } from './health/health.module';
import { OwnerModule } from './owner/owner.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { AdminModule } from './admin/admin.module';
import { ReviewsModule } from './reviews/reviews.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ComplaintsModule } from './complaints/complaints.module';
import { RealtimeDemoModule } from './realtime-demo/realtime-demo.module';
import { WebIntegrationModule } from './integration/web-integration.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.SPORTGROUND_DISTRIBUTED === '1',
      envFilePath: [
        resolve(__dirname, '../../.env.local'),
        resolve(__dirname, '../.env'),
        resolve(__dirname, '../../.env'),
      ],
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'test', 'production')
          .default('development'),
        PORT: Joi.number().port().default(3000),
        FRONTEND_ORIGIN: Joi.string().uri().default('http://localhost:5173'),
        DATABASE_URL: Joi.string().required(),
        DATABASE_URL_UNPOOLED: Joi.string().optional(),
        NEON_REALTIME_SECRET: Joi.string().allow('').optional(),
        JWT_SECRET: Joi.string().min(32).required(),
        JWT_EXPIRES_IN: Joi.string().default('1h'),
        JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
        RESEND_API_KEY: Joi.string().allow('').optional(),
        EMAIL_FROM: Joi.string().allow('').optional(),
        CLOUDINARY_CLOUD_NAME: Joi.string().allow('').optional(),
        CLOUDINARY_API_KEY: Joi.string().allow('').optional(),
        CLOUDINARY_API_SECRET: Joi.string().allow('').optional(),
      }),
    }),
    PrismaModule,
    UsersModule,
    AuthModule,
    FieldsModule,
    ...(process.env.SPORTGROUND_DISTRIBUTED === '1' ? [WebIntegrationModule] : [BookingsModule]),
    HealthModule,
    OwnerModule,
    AdminModule,
    ReviewsModule,
    NotificationsModule,
    ComplaintsModule,
    RealtimeDemoModule,
  ],
})
export class AppModule {}
