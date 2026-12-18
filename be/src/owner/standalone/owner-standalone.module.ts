import { Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { JwtStrategy } from '../../auth/jwt.strategy';
import { PrismaClient } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from '../../users/users.service';
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
import { OwnershipService } from '../common/ownership.service';
import { CloudinaryService } from '../fields/cloudinary.service';
import { OwnerFieldsService } from '../fields/owner-fields.service';
import { PricingController } from '../pricing/pricing.controller';
import { PricingService } from '../pricing/pricing.service';
import { VenuesService } from '../venues/venues.service';
import { OwnerCatalogController, OwnerIntegrationController, OwnerOpsController } from './owner-standalone.controller';

function requiredSecret(name: string) {
  const value = process.env[name];
  if (!value || value.length < 24) throw new Error(`${name} must be at least 24 characters`);
  return value;
}

@Injectable()
export class OwnerDatabase extends PrismaClient implements OnModuleInit, OnModuleDestroy {


  constructor() {
    const connectionString = process.env.OWNER_DATABASE_URL;
    if (!connectionString) throw new Error('OWNER_DATABASE_URL is required (no fallback to DATABASE_URL)');
    const owner = new URL(connectionString);
    if (!['postgresql:', 'postgres:'].includes(owner.protocol) || owner.pathname.length < 2) {
      throw new Error('OWNER_DATABASE_URL must name a separate PostgreSQL database');
    }
    const ownerIdentity = (url: URL) => `${url.hostname.toLowerCase()}:${url.port || '5432'}${url.pathname}`;
    for (const value of [process.env.DATABASE_URL, process.env.DATABASE_URL_POOLED, process.env.DATABASE_URL_UNPOOLED]) {
      if (value && ownerIdentity(owner) === ownerIdentity(new URL(value))) {
        throw new Error('Owner service must not use the shared application database');
      }
    }
    const pool = new Pool({ connectionString, connectionTimeoutMillis: 3000, query_timeout: 3000 });
    super({ adapter: new PrismaPg(pool, { disposeExternalPool: true }) });

  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({
      ignoreEnvFile: true,
      skipProcessEnv: true,
      load: [() => ({
        JWT_SECRET: requiredSecret('OWNER_JWT_SECRET'),
        OWNER_SERVICE_TOKEN: requiredSecret('OWNER_SERVICE_TOKEN'),
      })],
    }),
    PassportModule,
  ],
  controllers: [OwnerOpsController, OwnerCatalogController, PricingController, OwnerIntegrationController],
  providers: [
    OwnerDatabase,
    { provide: PrismaService, useExisting: OwnerDatabase },
    UsersService,
    JwtStrategy,
    ApprovedOwnerGuard,
    OwnershipService,
    CloudinaryService,
    OwnerFieldsService,
    PricingService,
    VenuesService,
  ],
})
export class OwnerStandaloneModule {}
