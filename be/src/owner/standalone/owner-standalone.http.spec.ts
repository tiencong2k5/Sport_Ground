import 'reflect-metadata';
import * as assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Module, type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { JwtStrategy } from '../../auth/jwt.strategy';
import { ApiExceptionFilter } from '../../common/api-exception.filter';
import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from '../../users/users.service';
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
import { OwnerFieldsService } from '../fields/owner-fields.service';
import { PricingController } from '../pricing/pricing.controller';
import { PricingService } from '../pricing/pricing.service';
import { VenuesService } from '../venues/venues.service';
import { OwnerCatalogController, OwnerIntegrationController, OwnerOpsController } from './owner-standalone.controller';

const signerKey = 'test-only-fixture-signing-key-123';
const serviceKey = 'test-only-fixture-service-key-123';
const ownerId = 'f0000000-0000-4000-8000-000000000001';
const venueId = 'f0000000-0000-4000-8000-000000000002';
const fieldId = 'f0000000-0000-4000-8000-000000000003';
const validParams = new URLSearchParams({
  startAt: '2099-06-09T08:00:00+07:00', endAt: '2099-06-09T09:00:00+07:00',
});
let available = true;
let blocked = false;
const dbStub = {
  $queryRaw: async () => { if (!available) throw new Error('unavailable'); },
  ownerApplication: { findFirst: async () => ({ status: 'APPROVED' }) },
  sportField: { findFirst: async () => ({ operatingHours: [{ openTime: new Date('1970-01-01T06:00:00Z'), closeTime: new Date('1970-01-01T22:00:00Z'), slotDuration: 60, isClosed: false }] }) },
  courtBlock: { findFirst: async () => blocked ? { id: fieldId } : null },
};

@Module({
  imports: [PassportModule],
  controllers: [OwnerOpsController, OwnerCatalogController, PricingController, OwnerIntegrationController],
  providers: [
    JwtStrategy, ApprovedOwnerGuard,
    { provide: ConfigService, useValue: new ConfigService({ JWT_SECRET: signerKey, OWNER_SERVICE_TOKEN: serviceKey }) },
    { provide: PrismaService, useValue: dbStub },
    { provide: UsersService, useValue: { findByIdWithRoles: async (id: string) => ({
      id, email: 'OWNER@example.invalid', name: 'Fixture', phone: null, status: 'ACTIVE',
      tokenVersion: 0, roles: [{ role: { name: id === ownerId ? 'OWNER' : 'CUSTOMER' } }],
    }) } },
    { provide: VenuesService, useValue: { findMine: async (who: string) => [{ ownerId: who, id: venueId }], findOne: async () => ({ id: venueId }), setHours: async () => [] } },
    { provide: OwnerFieldsService, useValue: { findOne: async () => ({ id: fieldId }), findByVenue: async () => [{ id: fieldId }] } },
    { provide: PricingService, useValue: { quote: async () => ({ totalPrice: 120000, segments: [] }) } },
  ],
})
class TestOwnerModule {}

describe('Owner service HTTP contract (local, storage and business outputs mocked)', () => {
  let app: INestApplication;
  let root: string;
  let token: string;
  let otherToken: string;
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const internal = () => ({ 'X-Owner-Service-Token': serviceKey });
  const quote = () => `/internal/owner/fields/${fieldId}/operational-quote?${validParams}`;

  before(async () => {
    app = await NestFactory.create(TestOwnerModule, { logger: false, abortOnError: false });
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new ApiExceptionFilter());
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.listen(0, '127.0.0.1');
    root = `${await app.getUrl()}/api/v1`;
    const jwt = new JwtService({ secret: signerKey });
    token = await jwt.signAsync({ sub: ownerId, tokenUse: 'access', tokenVersion: 0 }, { expiresIn: '5m' });
    otherToken = await jwt.signAsync({ sub: venueId, tokenUse: 'access', tokenVersion: 0 }, { expiresIn: '5m' });
  });

  after(async () => { await app?.close(); });

  it('readiness checks DB dependency and returns 503 when it is unavailable', async () => {
    assert.equal((await fetch(root + '/health')).status, 200);
    available = false;
    try { assert.equal((await fetch(root + '/health')).status, 503); }
    finally { available = true; }
  });
  it('publishes OpenAPI with nine owner operations', async () => {
    const response = await fetch(root + '/openapi.json');
    assert.equal(response.status, 200);
    const spec = await response.json() as { openapi: string; paths: Record<string, unknown> };
    assert.equal(spec.openapi, '3.0.3');
    assert.equal(Object.entries(spec.paths).filter(([path]) => path.startsWith('/owner/')).reduce((n, [, ops]) => n + Object.keys(ops as object).length, 0), 9);
  });
  it('rejects missing credentials', async () => {
    assert.equal((await fetch(root + '/owner/venues')).status, 401);
  });
  it('rejects a valid non-owner JWT', async () => {
    assert.equal((await fetch(root + '/owner/venues', { headers: { Authorization: `Bearer ${otherToken}` } })).status, 403);
  });
  it('routes OWNER list and field detail', async () => {
    const list = await fetch(root + '/owner/venues', { headers: auth() });
    assert.equal(list.status, 200);
    assert.deepEqual(await list.json(), [{ ownerId, id: venueId }]);
    const field = await fetch(root + `/owner/fields/${fieldId}`, { headers: auth() });
    assert.equal(field.status, 200);
    assert.deepEqual(await field.json(), { id: fieldId });
  });
  it('validates UUIDs and rejects invalid operating hours bodies', async () => {
    assert.equal((await fetch(root + '/owner/venues/bad', { headers: auth() })).status, 400);
    const response = await fetch(root + `/owner/venues/${venueId}/hours`, {
      method: 'PUT', headers: { ...auth(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ days: [] }),
    });
    assert.equal(response.status, 400);
  });
  it('protects internal quote and checks not within a block', async () => {
    assert.equal((await fetch(root + quote())).status, 401);
    const ok = await fetch(root + quote(), { headers: internal() });
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { fieldId, startAt: '2099-06-09T01:00:00.000Z', endAt: '2099-06-09T02:00:00.000Z', slotMinutes: 60, totalPrice: 120000, segments: [] });
    blocked = true;
    try { assert.equal((await fetch(root + quote(), { headers: internal() })).status, 409); }
    finally { blocked = false; }
  });
  it('rejects missing zone and rejects off-grid slots', async () => {
    const base = root + `/internal/owner/fields/${fieldId}/operational-quote?`;
    const missingOffset = new URLSearchParams({ ...Object.fromEntries(validParams), startAt: '2099-06-09T08:00:00' });
    const misaligned = new URLSearchParams({ ...Object.fromEntries(validParams), startAt: '2099-06-09T08:30:00+07:00' });
    assert.equal((await fetch(base + missingOffset, { headers: internal() })).status, 400);
    assert.equal((await fetch(base + misaligned, { headers: internal() })).status, 409);
  });
});
