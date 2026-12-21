// Run only in an isolated demo stack: prepare, outage, recover. The outage is
// injected into this test process; running services keep their normal settings.
// State in /tmp contains a short-lived test JWT and is removed on recovery.
import assert from 'node:assert/strict';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { BookingService } from '../src/booking-service.js';
import { OwnerClient } from '../src/owner-client.js';
import { createPool } from '../src/db.js';
import { loadConfig } from '../src/config.js';
import { createProjector } from '../src/projector.js';
if (process.env.ALLOW_WEB_SMOKE !== '1' || !process.env.WEB_DEMO_PASSWORD) throw new Error('Isolated demo stack opt-in required');
const phase = process.argv[2];
const config = loadConfig(); const pool = createPool(config.databaseUrl);
const owner = new OwnerClient({ ...config.owner, resilienceMode: 'safe' });
const service = new BookingService({ pool, owner });
const base = process.env.BASE_URL ?? 'http://gateway:8080';
const stateFile = '/tmp/sport-ground-web-fault-state.json';
const contact = { customerName: 'Fault smoke', customerPhone: '0912345678' };
const request = async (path, token, body) => fetch(`${base}/api/v1${path}`, {
  method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
});
try {
  if (phase === 'prepare') {
    const response = await request('/auth/login', null, { email: 'customer@sportground.test', password: process.env.WEB_DEMO_PASSWORD });
    assert.equal(response.status, 201); const { accessToken } = await response.json();
    const date = new Date(Date.now() + (500 + Math.floor(Math.random() * 300)) * 86400000).toISOString().slice(0, 10);
    const range = { fieldId: 'a0000000-0000-4000-8000-000000000007', startAt: `${date}T13:00:00+07:00`, endAt: `${date}T14:00:00+07:00` };
    const held = await request('/bookings/holds', accessToken, range); assert.equal(held.status, 201);
    await writeFile(stateFile, JSON.stringify({ accessToken, range, hold: await held.json() }), { mode: 0o600 });
  } else {
    const state = JSON.parse(await readFile(stateFile, 'utf8'));
    const user = { id: 'c0000000-0000-4000-8000-000000000001' };
    if (phase === 'outage') {
      const unavailable = new OwnerClient({ ...config.owner, baseUrl: 'http://127.0.0.1:1/api/v1', resilienceMode: 'safe' });
      const faultService = new BookingService({ pool, owner: unavailable });
      await assert.rejects(faultService.confirmHold(user, state.hold.id, contact), (error) => [503, 504].includes(error.statusCode));
      assert.equal((await pool.query('SELECT status FROM bookings WHERE id=$1', [state.hold.id])).rows[0].status, 'HOLD');
      const other = { id: 'c0000000-0000-4000-8000-000000000002' };
      const range = { ...state.range, startAt: state.range.startAt.replace('13:00', '15:00'), endAt: state.range.endAt.replace('14:00', '16:00') };
      await assert.rejects(faultService.hold(other, range), (error) => [503, 504].includes(error.statusCode));
      const failed = (await pool.query('SELECT id,status FROM bookings WHERE user_id=$1 AND start_at=$2 ORDER BY created_at DESC LIMIT 1', [other.id, range.startAt])).rows[0];
      assert.equal(failed.status, 'RELEASED'); state.failedId = failed.id;
      assert.ok((await pool.query('SELECT 1 FROM booking_projection_outbox WHERE booking_id=$1', [failed.id])).rowCount > 0);
      await writeFile(stateFile, JSON.stringify(state), { mode: 0o600 });
    } else if (phase === 'recover') {
      const confirmed = await request(`/bookings/holds/${state.hold.id}/confirm`, state.accessToken, contact);
      assert.equal(confirmed.status, 200); assert.equal((await confirmed.json()).status, 'PENDING');
      await createProjector(pool, owner).flush();
      assert.equal((await pool.query('SELECT 1 FROM booking_projection_outbox WHERE delivered_at IS NULL')).rowCount, 0);
      // Replay both stale and latest events: receiver must not regress state or
      // emit duplicate notifications after at-least-once delivery.
      const events = (await pool.query('SELECT id::text,payload FROM booking_projection_outbox WHERE booking_id=$1 ORDER BY id', [state.hold.id])).rows;
      for (const event of [events[0], events.at(-1)]) {
        const replay = await fetch(`${config.owner.baseUrl}/internal/web/projections`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Owner-Service-Token': config.owner.serviceToken },
          body: JSON.stringify({ eventId: event.id, booking: event.payload }),
        });
        assert.equal(replay.status, 201); assert.equal((await replay.json()).applied, false);
      }
      await service.cancel(user, state.hold.id, { reason: 'Fault smoke cleanup' });
      await createProjector(pool, owner).flush(); await unlink(stateFile);
    } else throw new Error('Expected prepare, outage or recover');
  }
  console.log(JSON.stringify({ result: 'passed', phase }));
} finally { await pool.end(); }
