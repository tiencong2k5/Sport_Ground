import 'reflect-metadata';
import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { WebIntegrationController } from './web-integration.controller';
import { PrismaService } from '../prisma/prisma.service';
import { FieldsService } from '../fields/fields.service';

function fixture() {
  let sequence: bigint | null = null;
  let writes = 0;
  const tx = {
    $queryRaw: async () => [],
    bookingProjectionCursor: {
      findUnique: async () => sequence === null ? null : { sequence },
      upsert: async ({ create }: { create: { sequence: bigint } }) => { sequence = create.sequence; },
    },
    bookingHold: { upsert: async () => { writes++; } },
  };
  const db = { $transaction: async (callback: (value: typeof tx) => unknown) => callback(tx) };
  const controller = new WebIntegrationController(db as unknown as PrismaService, {} as FieldsService);
  const booking = {
    id: 'a0000000-0000-4000-8000-000000000010', user_id: 'c0000000-0000-4000-8000-000000000001',
    field_id: 'a0000000-0000-4000-8000-000000000099', status: 'HOLD',
    start_at: '2099-01-01T10:00:00Z', end_at: '2099-01-01T11:00:00Z',
    hold_expires_at: '2099-01-01T09:05:00Z', field_snapshot: null,
  };
  return { controller, booking, writes: () => writes, sequence: () => sequence };
}

describe('Owner read projection', () => {
  it('acknowledges unquoted hold/compensation/expiry without touching field foreign keys', async () => {
    const f = fixture();
    for (const [index, status] of ['HOLD', 'RELEASED', 'EXPIRED'].entries()) {
      assert.deepEqual(await f.controller.project({ eventId: String(index + 1), booking: { ...f.booking, status } }), { applied: true });
    }
    assert.equal(f.writes(), 0); assert.equal(f.sequence(), 3n);
  });
  it('materializes an accepted quote then ignores replayed/stale events', async () => {
    const f = fixture();
    await f.controller.project({ eventId: '2', booking: { ...f.booking, field_snapshot: { id: f.booking.field_id } } });
    assert.equal(f.writes(), 1);
    for (const eventId of ['1', '2']) assert.deepEqual(await f.controller.project({ eventId, booking: f.booking }), { applied: false });
    assert.equal(f.writes(), 1); assert.equal(f.sequence(), 2n);
  });
});
