import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'prisma/config'

for (const envPath of [
  fileURLToPath(new URL('../.env.local', import.meta.url)),
  fileURLToPath(new URL('./.env', import.meta.url)),
]) {
  if (existsSync(envPath)) process.loadEnvFile(envPath)
}

const migrationUrl =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
if (!migrationUrl) {
  throw new Error('DATABASE_URL_UNPOOLED or DATABASE_URL is required')
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: migrationUrl,
  },
})
