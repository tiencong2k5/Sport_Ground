import 'reflect-metadata';

// A dedicated Owner process: its existing support modules share Owner's store.
// No legacy booking routes are registered in distributed mode.
process.env.SPORTGROUND_DISTRIBUTED = '1';
if (!process.env.OWNER_DATABASE_URL || !process.env.OWNER_JWT_SECRET || !process.env.OWNER_SERVICE_TOKEN) {
  throw new Error('Owner deployment requires OWNER_DATABASE_URL, OWNER_JWT_SECRET and OWNER_SERVICE_TOKEN');
}
process.env.DATABASE_URL = process.env.OWNER_DATABASE_URL;
process.env.JWT_SECRET = process.env.OWNER_JWT_SECRET;
process.env.PORT = process.env.PORT ?? process.env.OWNER_PORT ?? '3012';
void import('../main');
