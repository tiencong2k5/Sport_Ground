import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingService } from '../src/booking-service.js';
import { HttpError } from '../src/errors.js';
import { OwnerUnavailableError } from '../src/owner-client.js';
import { createProjector } from '../src/projector.js';
import { canTransition, ownerDecisionBlockedReason } from '../src/policy.js';
import { requireAuth } from '../src/auth.js';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { once } from 'node:events';

const fixture = () => ({
  id: 'a0000000-0000-4000-8000-000000000010', code: 'TEST',
  user_id: 'c0000000-0000-4000-8000-000000000001', field_id: 'a0000000-0000-4000-8000-000000000007',
  status: 'HOLD', start_at: new Date('2099-01-02T01:00:00Z'), end_at: new Date('2099-01-02T02:00:00Z'),
  hold_expires_at: new Date('2099-01-01T00:00:00Z'), total_price: 120000, slot_minutes: 60, quote_version: 'v1',
});
const contact = { customerName: 'Test user', customerPhone: '0912345678' };

describe('Web integration invariants', () => {
  it('returns a committed mutation even when projection remains unavailable', async () => {
    const secret = 'synthetic-secret-only-used-for-tests';
    const token = jwt.sign({ sub: fixture().user_id, tokenUse: 'access' }, secret);
    const app = createApp({ jwtSecret: secret, pool: {}, owner: { getSession: async () => ({ userId: fixture().user_id, roles: ['CUSTOMER'] }) },
      service: { hold: async () => ({ id: 'committed' }) }, projector: { flush: () => new Promise(() => {}) } });
    const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
    try {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/bookings/holds`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(1500),
      });
      assert.equal(response.status, 201); assert.equal((await response.json()).id, 'committed');
    } finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  });
  it('compensates when writing the quoted hold snapshot fails', async () => {
    const hold = fixture(); let released = false;
    const query = async (sql) => {
      if (sql.includes('INSERT INTO bookings')) return { rows: [hold] };
      if (sql.includes('SET total_price')) throw new Error('snapshot unavailable');
      if (sql.includes("SET status = 'RELEASED'")) released = true;
      return { rows: [], rowCount: 0 };
    };
    const service = new BookingService({ pool: { query, connect: async () => ({ query, release() {} }) },
      owner: { getOperationalQuote: async () => ({ totalPrice: 120000, slotMinutes: 60 }) } });
    await assert.rejects(service.hold({ id: hold.user_id }, { fieldId: hold.field_id, startAt: hold.start_at.toISOString(), endAt: hold.end_at.toISOString() }), /snapshot unavailable/);
    assert.equal(released, true);
  });

  it('filters owner lists by inclusive Vietnam dates and rejects invalid dates', async () => {
    const queries = [];
    const service = new BookingService({ pool: { query: async (sql, params) => {
      queries.push({ sql, params }); return { rows: sql.includes('count(*)') ? [{ total: 0 }] : [] };
    } }, owner: { listOwnedFieldIds: async () => [fixture().field_id] } });
    await service.ownerList({ token: 'test' }, { from: '2099-01-02', to: '2099-01-03', pageSize: 5 });
    assert.equal(queries[0].params[2].toISOString(), '2099-01-01T17:00:00.000Z');
    assert.equal(queries[0].params[3].toISOString(), '2099-01-03T17:00:00.000Z');
    assert.ok(queries[0].sql.includes('LIMIT $5 OFFSET $6'));
    await assert.rejects(service.ownerList({}, { from: '2099-02-30' }), { statusCode: 400 });
    await assert.rejects(service.ownerList({}, { from: '2099-01-03', to: '2099-01-02' }), { statusCode: 400 });
  });

  it('rejects a locally valid JWT when the identity service revokes its session', async () => {
    const secret = 'synthetic-secret-only-used-for-tests';
    const token = jwt.sign({ sub: fixture().user_id, tokenUse: 'access' }, secret);
    const middleware = requireAuth(secret, { owner: { getSession: async () => { throw new HttpError(401, 'Session revoked'); } }, role: 'CUSTOMER' });
    let error;
    await middleware({ get: () => `Bearer ${token}` }, {}, (value) => { error = value; });
    assert.equal(error.statusCode, 401);
  });
  it('never silently replaces the held price or its version at confirmation', async () => {
    for (const quote of [{ totalPrice: 240000, quoteVersion: 'v1' }, { totalPrice: 120000, quoteVersion: 'v2' }]) {
      const hold = fixture(); let writes = 0;
      const service = new BookingService({ pool: { query: async () => ({ rows: [hold] }), connect: async () => { writes++; } },
        owner: { getOperationalQuote: async () => quote } });
      await assert.rejects(service.confirmHold({ id: hold.user_id }, hold.id, contact), { code: 'PRICE_CHANGED', statusCode: 409 });
      assert.equal(writes, 0);
    }
  });

  it('releases a hold on a business rejection, retains it on an infrastructure failure', async () => {
    for (const error of [new HttpError(409, 'Blocked', 'FIELD_UNAVAILABLE'), new OwnerUnavailableError(504, 'Timeout')]) {
      const hold = fixture(); let released = false;
      const pool = { query: async (sql) => {
        if (sql.includes('SELECT *')) return { rows: [hold] };
        if (sql.includes("SET status = 'RELEASED'")) released = true;
        return { rowCount: 0, rows: [] };
      } };
      const service = new BookingService({ pool, owner: { getOperationalQuote: async () => { throw error; } } });
      await assert.rejects(service.confirmHold({ id: hold.user_id }, hold.id, contact), { statusCode: error.statusCode });
      assert.equal(released, error.statusCode === 409);
    }
  });

  it('only completes a confirmed booking after its ending time', () => {
    const now = new Date('2099-01-02T03:00:00Z');
    assert.equal(canTransition('CONFIRMED', 'COMPLETED'), true);
    assert.equal(canTransition('PENDING', 'COMPLETED'), false);
    assert.equal(ownerDecisionBlockedReason({ ...fixture(), status: 'CONFIRMED' }, 'COMPLETED', now), null);
    assert.ok(ownerDecisionBlockedReason({ ...fixture(), status: 'CONFIRMED' }, 'COMPLETED', new Date('2099-01-02T01:30:00Z')));
  });

  it('keeps a failed outbox event pending and acknowledges only after successful delivery', async () => {
    let fail = true; let acknowledged = false; let deliveries = 0;
    const pool = { query: async (sql) => {
      if (sql.startsWith('SELECT')) return { rows: acknowledged ? [] : [{ id: '7', payload: fixture() }] };
      acknowledged = true; return { rowCount: 1 };
    } };
    const projector = createProjector(pool, { publishProjection: async () => { deliveries++; if (fail) throw new Error('Owner down'); } });
    await projector.flush(); assert.equal(acknowledged, false);
    fail = false;
    await projector.flush(); assert.equal(acknowledged, true); assert.equal(deliveries, 2);
  });
});
