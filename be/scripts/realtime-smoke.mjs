import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRealtimeClient } from '@neon/realtime/client';
import { createRealtime, rawSql } from '@neon/realtime/server';
import { Pool } from 'pg';

process.loadEnvFile(fileURLToPath(new URL('../../.env.local', import.meta.url)));

const { DATABASE_URL, NEON_REALTIME_URL, NEON_REALTIME_SECRET } = process.env;
if (!DATABASE_URL || !NEON_REALTIME_URL || !NEON_REALTIME_SECRET) {
  throw new Error('DATABASE_URL, NEON_REALTIME_URL, and NEON_REALTIME_SECRET are required');
}

const id = randomUUID();
const message = `Realtime smoke ${id}`;
const query = rawSql(
  'SELECT id, message, created_at FROM realtime_demo WHERE id = $1::uuid',
  [id],
);
const issuer = createRealtime({ secret: NEON_REALTIME_SECRET, db: 'neondb' });
const sealedQuery = await issuer.seal({ query });
const client = createRealtimeClient({ url: NEON_REALTIME_URL });
const subscription = client.subscribe(sealedQuery);
const pool = new Pool({ connectionString: DATABASE_URL });
const stopListening = subscription.onChange(({ status, error }) => {
  process.stdout.write(`Subscriber status: ${status}${error ? ` (${error.message})` : ''}\n`);
});

try {
  await subscription.awaitRows((rows) => rows.length === 0, 15_000);
  process.stdout.write('Subscriber connected to the sealed query.\n');

  const inserted = await pool.query(
    'INSERT INTO realtime_demo (id, message) VALUES ($1::uuid, $2) RETURNING pg_current_xact_id()::text AS txid',
    [id, message],
  );
  await subscription.awaitTxId(inserted.rows[0].txid, 15_000);
  await subscription.awaitRows((rows) => rows.some((row) => row.id === id), 15_000);
  process.stdout.write(`Subscriber received committed row: ${message}\n`);
} finally {
  subscription.unsubscribe();
  stopListening();
  client.close();
  await pool.query('DELETE FROM realtime_demo WHERE id = $1::uuid', [id]).catch(() => undefined);
  await pool.end();
}
