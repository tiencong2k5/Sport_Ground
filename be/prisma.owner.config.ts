import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // No .env loading or fallback to the monolith's DATABASE_URL.
  datasource: { url: process.env.OWNER_DATABASE_URL ?? '' },
});
