import { createApp } from './app.js';
import { BookingService } from './booking-service.js';
import { loadConfig } from './config.js';
import { createPool, migrate, waitForDatabase } from './db.js';
import { OwnerClient } from './owner-client.js';
import { createProjector } from './projector.js';

// Log dạng JSON một dòng, có requestId để nối với log của Gateway
const log = (entry) => console.log(JSON.stringify({ time: new Date().toISOString(), service: 'booking', ...entry }));

const config = loadConfig();
const pool = createPool(config.databaseUrl);
pool.on('error', (error) => log({ level: 'error', event: 'db_pool_error', error: error.message }));

await waitForDatabase(pool);
await migrate(pool);

const owner = new OwnerClient({ ...config.owner, resilienceMode: config.resilienceMode }, { log });
const service = new BookingService({ pool, owner, holdMinutes: config.holdMinutes, resilienceMode: config.resilienceMode, log });
const projector = createProjector(pool, owner, log);
const app = createApp({ service, owner, pool, jwtSecret: config.jwtSecret, projector, log });
const projectionTimer = setInterval(() => void projector.flush(), 1000);
projectionTimer.unref();

// Dọn chỗ giữ hết hạn mỗi phút
const sweeper = setInterval(() => {
  service.expireHolds()
    .then((count) => count && log({ event: 'holds_expired', count }))
    .catch((error) => log({ level: 'error', event: 'expire_failed', error: error.message }));
}, 60_000);
sweeper.unref();

const server = app.listen(config.port, config.bind, () => {
  log({ event: 'started', port: config.port, ownerServiceUrl: config.owner.baseUrl, resilienceMode: config.resilienceMode });
});

async function shutdown(signal) {
  log({ event: 'stopping', signal });
  clearInterval(sweeper);
  clearInterval(projectionTimer);
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
