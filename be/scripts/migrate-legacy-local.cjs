// Copies the legacy local database into a new Admin-schema database without modifying the source.
// Run from be/: node scripts/migrate-legacy-local.cjs [new_database_name]
const { Client } = require('pg');
const { randomUUID } = require('node:crypto');
const { existsSync, readFileSync, writeFileSync, copyFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

async function main() {
  const envPath = resolve('.env');
  process.loadEnvFile(envPath);
  const sourceUrl = new URL(process.env.DATABASE_URL);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(sourceUrl.hostname)) {
    throw new Error('This migration only supports local databases.');
  }
  const databaseName = process.argv[2] ?? `${sourceUrl.pathname.slice(1)}_admin_20261208`;
  if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(databaseName) || `/${databaseName}` === sourceUrl.pathname) {
    throw new Error('Choose a different, valid database name.');
  }
  if (existsSync(resolve('../.env.local'))) {
    throw new Error('A root .env.local takes precedence. Review that configuration before migrating.');
  }
  const source = new Client({ connectionString: sourceUrl.toString() });
  const targetUrl = new URL(sourceUrl);
  targetUrl.pathname = `/${databaseName}`;
  const target = new Client({ connectionString: targetUrl.toString() });
  let targetConnected = false;
  try {
    await source.connect();
    if (!(await source.query(`SELECT to_regclass('public."OwnerProfile"') AS legacy`)).rows[0].legacy) {
      throw new Error('The source is not a legacy owner database.');
    }
    if ((await source.query('SELECT 1 FROM pg_database WHERE datname=$1', [databaseName])).rowCount) {
      throw new Error('The target already exists; choose a new name. The source was not modified.');
    }
    await source.query(`CREATE DATABASE "${databaseName}"`);
    const migration = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
      cwd: process.cwd(), env: { ...process.env, DATABASE_URL: targetUrl.toString(), DATABASE_URL_UNPOOLED: targetUrl.toString() },
      encoding: 'utf8',
    });
    if (migration.status !== 0) throw new Error(migration.stderr || 'Target schema migration failed');
    console.log('Created target schema.');
    await target.connect();
    targetConnected = true;
    await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const data = {};
    for (const table of ['User', 'OwnerProfile', 'Venue', 'VenueOperatingHour', 'SportField', 'PriceRule', 'FieldBlock', 'Booking', 'Review']) {
      data[table] = (await source.query(`SELECT * FROM "${table}"`)).rows;
    }
    const insert = async (table, row) => {
      const keys = Object.keys(row);
      await target.query(`INSERT INTO "${table}" (${keys.map((key) => `"${key}"`).join(',')}) VALUES (${keys.map((_, index) => `$${index + 1}`).join(',')})`, Object.values(row));
    };
    const time = (minute) => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00`;
    const now = new Date();
    await target.query('BEGIN');
    const roleIds = {};
    for (const name of ['CUSTOMER', 'OWNER', 'ADMIN']) {
      roleIds[name] = randomUUID();
      await insert('Role', { id: roleIds[name], name });
    }
    for (const user of data.User) {
      await insert('User', { id: user.id, email: user.email, name: user.name, passwordHash: user.passwordHash,
        phone: data.OwnerProfile.find((profile) => profile.userId === user.id)?.phone ?? null,
        createdAt: user.createdAt, updatedAt: user.updatedAt });
      await insert('UserRole', { id: randomUUID(), userId: user.id, roleId: roleIds[user.role === 'USER' ? 'CUSTOMER' : user.role] });
    }
    for (const profile of data.OwnerProfile) {
      await insert('OwnerApplication', { id: randomUUID(), userId: profile.userId, businessName: profile.businessName,
        representativeName: data.User.find((user) => user.id === profile.userId).name,
        businessAddress: profile.address, businessPhone: profile.phone, status: profile.status,
        reviewReason: profile.rejectReason, submittedAt: profile.createdAt, reviewedAt: profile.reviewedAt });
    }
    const complexes = new Map();
    for (const venue of data.Venue) {
      complexes.set(venue.id, venue);
      await insert('CourtComplex', { id: venue.id, ownerId: venue.ownerId, name: venue.name, address: venue.address,
        province: venue.city, district: venue.district, phone: venue.phone, description: venue.description,
        imageUrls: venue.imageUrls, status: venue.isActive ? 'ACTIVE' : 'INACTIVE', createdAt: venue.createdAt, updatedAt: venue.updatedAt });
    }
    const sportIds = new Map();
    const fieldComplexIds = new Map();
    const defaultOwner = data.User.find((user) => user.role === 'OWNER');
    for (const field of data.SportField) {
      let complex = complexes.get(field.venueId);
      if (!complex) {
        if (!defaultOwner) throw new Error('Unassigned fields need a local owner account.');
        complex = { id: randomUUID(), ownerId: defaultOwner.id, slotMinutes: 60 };
        complexes.set(complex.id, complex);
        await insert('CourtComplex', { id: complex.id, ownerId: complex.ownerId, name: field.name,
          address: field.location, status: 'ACTIVE', createdAt: field.createdAt, updatedAt: field.updatedAt });
      }
      fieldComplexIds.set(field.id, complex.id);
      if (!sportIds.has(field.sportType)) {
        const id = randomUUID();
        sportIds.set(field.sportType, id);
        await insert('SportType', { id, name: field.sportType });
      }
      await insert('SportField', { id: field.id, complexId: complex.id, sportTypeId: sportIds.get(field.sportType),
        name: field.name, code: field.id, description: field.description, imageUrls: field.imageUrls,
        isActive: field.isActive, createdAt: field.createdAt, updatedAt: field.updatedAt });
      const hours = data.VenueOperatingHour.filter((hour) => hour.venueId === field.venueId);
      for (const dayOfWeek of [0, 1, 2, 3, 4, 5, 6]) {
        const day = hours.find((hour) => hour.dayOfWeek === dayOfWeek) ?? { openMinute: 300, closeMinute: 1380, isClosed: false };
        await insert('OperatingHour', { id: randomUUID(), fieldId: field.id, dayOfWeek, openTime: time(day.openMinute),
          closeTime: time(day.closeMinute), isClosed: day.isClosed, slotDuration: complex.slotMinutes });
      }
      await insert('PricingRule', { id: randomUUID(), fieldId: field.id, name: 'Base rate', startTime: time(0),
        endTime: time(1440), pricePerHour: field.pricePerHour, priority: 0 });
      for (const rule of data.PriceRule.filter((item) => item.fieldId === field.id)) {
        for (const dayOfWeek of rule.dayType === 'WEEKEND' ? [0, 6] : [1, 2, 3, 4, 5]) {
          await insert('PricingRule', { id: randomUUID(), fieldId: field.id, name: rule.label || rule.dayType,
            dayOfWeek, startTime: time(rule.startMinute), endTime: time(rule.endMinute), pricePerHour: rule.pricePerHour, priority: 1 });
        }
      }
    }
    for (const block of data.FieldBlock) {
      await insert('CourtBlock', { ...block, createdBy: complexes.get(fieldComplexIds.get(block.fieldId)).ownerId });
    }
    for (const booking of data.Booking) {
      if (booking.status === 'HOLD') {
        await insert('BookingHold', { id: booking.id, fieldId: booking.fieldId, userId: booking.userId,
          startAt: booking.startAt, endAt: booking.endAt, expiresAt: booking.holdExpiresAt ?? now,
          status: booking.holdExpiresAt > now ? 'ACTIVE' : 'EXPIRED', createdAt: booking.createdAt });
        continue;
      }
      const minutes = (booking.endAt - booking.startAt) / 60000;
      const field = data.SportField.find((item) => item.id === booking.fieldId);
      const totalPrice = booking.totalPrice ?? Math.round(field.pricePerHour * minutes / 60);
      await insert('Booking', { id: booking.id, bookingCode: `SG-${booking.id.toUpperCase()}`, userId: booking.userId,
        fieldId: booking.fieldId, startAt: booking.startAt, endAt: booking.endAt, totalDuration: minutes, totalPrice,
        status: booking.status, contactName: booking.contactName, contactPhone: booking.contactPhone,
        customerNote: booking.note, cancellationReason: booking.cancelReason || booking.rejectReason,
        cancelledAt: booking.cancelledAt, confirmedAt: booking.status === 'CONFIRMED' ? booking.decidedAt : null,
        createdAt: booking.createdAt, updatedAt: booking.updatedAt });
      await insert('BookingSlot', { id: randomUUID(), bookingId: booking.id, startAt: booking.startAt,
        endAt: booking.endAt, unitPrice: totalPrice * 60 / minutes, subtotal: totalPrice });
      await insert('BookingStatusHistory', { id: randomUUID(), bookingId: booking.id, newStatus: booking.status,
        reason: booking.rejectReason || booking.cancelReason, changedAt: booking.decidedAt || booking.createdAt });
    }
    for (const review of data.Review) {
      const { fieldId, ...record } = review;
      await insert('Review', { ...record, complexId: fieldComplexIds.get(fieldId) });
    }
    for (const [table, expected] of [['User', data.User.length], ['SportField', data.SportField.length],
      ['OwnerApplication', data.OwnerProfile.length], ['Booking', data.Booking.filter((item) => item.status !== 'HOLD').length], ['Review', data.Review.length]]) {
      const count = Number((await target.query(`SELECT count(*) FROM "${table}"`)).rows[0].count);
      if (count !== expected) throw new Error(`Row count mismatch in ${table}`);
      console.log(`${table}: preserved ${count} row(s)`);
    }
    await target.query('COMMIT');
    await source.query('COMMIT');
    const backup = `${envPath}.before-admin-merge-${Date.now()}`;
    copyFileSync(envPath, backup, require('node:fs').constants.COPYFILE_EXCL);
    const original = readFileSync(envPath, 'utf8');
    writeFileSync(envPath, original.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${targetUrl.toString()}`)
      .replace(/^DATABASE_URL_UNPOOLED=.*$/m, `DATABASE_URL_UNPOOLED=${targetUrl.toString()}`));
    console.log(`Switched local application to ${databaseName}; source database kept intact. Environment backup: ${backup}`);
  } catch (error) {
    if (targetConnected) await target.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await source.end().catch(() => undefined);
    if (targetConnected) await target.end().catch(() => undefined);
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
