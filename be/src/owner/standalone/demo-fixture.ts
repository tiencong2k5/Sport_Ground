import 'reflect-metadata';
import { JwtService } from '@nestjs/jwt';
import { OwnerDatabase } from './owner-standalone.module';
import { minuteToTime } from '../pricing/price-calculator';

// Opt-in only. Never run this fixture against the existing application's database.
async function demoFixture() {
  const dbUrl = new URL(process.env.OWNER_DATABASE_URL ?? 'invalid:');
  const safeHosts = new Set(['owner-db', 'localhost', '127.0.0.1', '[::1]']);
  if (process.env.OWNER_ALLOW_DEMO_FIXTURE !== '1' ||
      dbUrl.pathname !== '/sport_ground_owner' || !safeHosts.has(dbUrl.hostname)) {
    throw new Error('Expected explicitly enabled local sport_ground_owner demo database');
  }
  const secret = process.env.OWNER_JWT_SECRET;
  if (!secret || secret.length < 24) throw new Error('Set OWNER_JWT_SECRET (minimum 24 characters)');
  const db = new OwnerDatabase();
  try {
    const ids = {
      user: 'a0000000-0000-4000-8000-000000000001',
      role: 'a0000000-0000-4000-8000-000000000002',
      userRole: 'a0000000-0000-4000-8000-000000000003',
      request: 'a0000000-0000-4000-8000-000000000004',
      venue: 'a0000000-0000-4000-8000-000000000005',
      type: 'a0000000-0000-4000-8000-000000000006',
      field: 'a0000000-0000-4000-8000-000000000007',
      price: 'a0000000-0000-4000-8000-000000000008',
    };
    await db.$transaction(async tx => {
      const user = await tx.user.upsert({ where: { id: ids.user }, update: {}, create: { id: ids.user, email: 'owner-fixture@example.invalid', name: 'Local Owner Fixture', passwordHash: 'disabled-local-fixture' } });
      const role = await tx.role.upsert({ where: { name: 'OWNER' }, update: {}, create: { id: ids.role, name: 'OWNER' } });
      await tx.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: role.id } }, update: {}, create: { id: ids.userRole, userId: user.id, roleId: role.id } });
      await tx.ownerApplication.upsert({ where: { id: ids.request }, update: {}, create: { id: ids.request, userId: user.id, businessName: 'Local Sports Center', representativeName: user.name, businessAddress: 'Local demonstration', businessPhone: '0900000000', status: 'APPROVED' } });
      await tx.courtComplex.upsert({ where: { id: ids.venue }, update: {}, create: { id: ids.venue, ownerId: user.id, name: 'Local Sports Center', address: 'Local demonstration', status: 'ACTIVE', updatedAt: new Date() } });
      const sport = await tx.sportType.upsert({ where: { name: 'Bong da (demo)' }, update: {}, create: { id: ids.type, name: 'Bong da (demo)' } });
      await tx.sportField.upsert({ where: { id: ids.field }, update: {}, create: { id: ids.field, complexId: ids.venue, sportTypeId: sport.id, name: 'San 1', code: 'LOCAL-1' } });
      for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
        const hourId = `a1000000-0000-4000-8000-00000000000${dayOfWeek}`;
        if (!await tx.operatingHour.findFirst({ where: { dayOfWeek, fieldId: ids.field } })) {
          await tx.operatingHour.create({ data: { id: hourId, fieldId: ids.field, dayOfWeek, openTime: minuteToTime(360), closeTime: minuteToTime(1320), slotDuration: 60 } });
        }
      }
      if (!await tx.pricingRule.findFirst({ where: { fieldId: ids.field } })) {
        await tx.pricingRule.create({ data: { id: ids.price, fieldId: ids.field, name: 'Gia demo', startTime: minuteToTime(360), endTime: minuteToTime(1320), pricePerHour: 120000 } });
      }
    });
    const user = await db.user.findUniqueOrThrow({ where: { id: ids.user } });
    const token = await new JwtService({ secret }).signAsync({ sub: ids.user, tokenUse: 'access', tokenVersion: user.tokenVersion }, { expiresIn: '1h' });
    // The caller uses this single short-lived demo credential in its local terminal only.
    process.stdout.write(JSON.stringify({ venueId: ids.venue, fieldId: ids.field, token }) + '\n');
  } finally {
    await db.onModuleDestroy();
  }
}

void demoFixture().catch(() => {
  console.error('Local Owner demo fixture failed; check opt-in, local database/migrations and signing configuration.');
  process.exitCode = 1;
});
