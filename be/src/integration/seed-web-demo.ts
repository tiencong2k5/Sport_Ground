import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { OwnerDatabase } from '../owner/standalone/owner-standalone.module';
import { minuteToTime } from '../owner/pricing/price-calculator';

async function seed() {
  if (process.env.OWNER_ALLOW_DEMO_FIXTURE !== '1') throw new Error('Explicit demo seed opt-in is required');
  const password = process.env.WEB_DEMO_PASSWORD;
  if (password && (password.length < 12 || Buffer.byteLength(password) > 72)) throw new Error('WEB_DEMO_PASSWORD must be 12-72 UTF-8 bytes');
  const db = new OwnerDatabase();
  try {
    const hash = password ? await bcrypt.hash(password, 12) : 'disabled-local-fixture';
    const ownerId = 'a0000000-0000-4000-8000-000000000001';
    const venueId = 'a0000000-0000-4000-8000-000000000005';
    const fieldId = 'a0000000-0000-4000-8000-000000000007';
    const accounts = [
      { id: ownerId, email: 'owner@sportground.test', name: 'Chủ sân demo', role: 'OWNER' },
      { id: 'c0000000-0000-4000-8000-000000000001', email: 'customer@sportground.test', name: 'Khách demo', role: 'CUSTOMER' },
      { id: 'c0000000-0000-4000-8000-000000000002', email: 'customer2@sportground.test', name: 'Khách demo 2', role: 'CUSTOMER' },
      { id: 'a0000000-0000-4000-8000-000000000009', email: 'admin@sportground.test', name: 'Quản trị demo', role: 'ADMIN' },
    ];
    await db.$transaction(async (tx) => {
      for (const account of accounts) {
        const existing = await tx.user.findUnique({ where: { id: account.id } });
        const user = await tx.user.upsert({ where: { id: account.id },
          create: { id: account.id, email: account.email, name: account.name, phone: '0912345678', passwordHash: hash },
          // Re-running a seed never resets an existing usable password.
          update: existing?.passwordHash === 'disabled-local-fixture' && password ? { passwordHash: hash } : {},
        });
        const role = await tx.role.upsert({ where: { name: account.role }, create: { id: randomUUID(), name: account.role }, update: {} });
        await tx.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: role.id } },
          create: { id: randomUUID(), userId: user.id, roleId: role.id }, update: {} });
      }
      await tx.ownerApplication.upsert({ where: { id: 'a0000000-0000-4000-8000-000000000004' }, update: {},
        create: { id: 'a0000000-0000-4000-8000-000000000004', userId: ownerId, businessName: 'Sport Ground Demo',
          representativeName: 'Chủ sân demo', businessPhone: '0912345678', businessAddress: 'Hà Nội', status: 'APPROVED' } });
      await tx.courtComplex.upsert({ where: { id: venueId }, update: {},
        create: { id: venueId, ownerId, name: 'Sport Ground Demo', address: 'Hà Nội', status: 'ACTIVE', updatedAt: new Date() } });
      const sport = await tx.sportType.upsert({ where: { name: 'Bóng đá 5' }, create: { id: randomUUID(), name: 'Bóng đá 5' }, update: {} });
      await tx.sportField.upsert({ where: { id: fieldId }, update: {},
        create: { id: fieldId, complexId: venueId, sportTypeId: sport.id, name: 'Sân demo 1', code: 'DEMO-1' } });
      for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
        if (!await tx.operatingHour.findFirst({ where: { fieldId, dayOfWeek } })) {
          await tx.operatingHour.create({ data: { id: randomUUID(), fieldId, dayOfWeek,
            openTime: minuteToTime(360), closeTime: minuteToTime(1320), slotDuration: 60 } });
        }
      }
      if (!await tx.pricingRule.findFirst({ where: { fieldId } })) {
        await tx.pricingRule.create({ data: { id: randomUUID(), fieldId, name: 'Giá demo', startTime: minuteToTime(360), endTime: minuteToTime(1320), pricePerHour: 120000 } });
      }
    });
    console.log('Demo catalog and accounts are ready. Passwords are not printed.');
  } finally { await db.onModuleDestroy(); }
}
void seed().catch((error: unknown) => { console.error(error instanceof Error ? error.message : 'Seed failed'); process.exitCode = 1; });
