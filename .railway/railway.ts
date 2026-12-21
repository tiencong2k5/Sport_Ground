import { database, defineRailway, github, project, service } from 'railway/iac';

// Apply to a dedicated SportGround environment after reviewing `config plan`.
export default defineRailway((ctx) => {
  const source = (rootDirectory = '/') => github('tiencong2k5/Sport_Ground', {
    branch: 'codex/gateway-web-deploy', rootDirectory,
  });
  const restart = { restartPolicyType: 'ON_FAILURE' as const, restartPolicyMaxRetries: 5 };
  const postgres17 = (name: string) => {
    const db = database(name, 'postgres', {
      image: 'ghcr.io/railwayapp-templates/postgres-ssl:17',
      defaultMountPath: '/var/lib/postgresql/data',
    });
    // Railway's provisioner may initialize its default PG18 directory before
    // applying a custom image. Keep the PG17 cluster in its own directory.
    db.variables = { PGDATA: { type: 'literal', value: '/var/lib/postgresql/data/pgdata17' } };
    return db;
  };
  const ownerDb = postgres17('owner-db');
  const bookingDb = postgres17('booking-db');
  const owner = service('owner', {
    source: source(),
    build: { builder: 'DOCKERFILE', dockerfilePath: 'be/Dockerfile.owner', watchPatterns: ['be/**', 'shared/**'] },
    preDeploy: './node_modules/.bin/prisma migrate deploy --config prisma.owner.config.ts',
    healthcheck: '/api/v1/health', healthcheckTimeout: 180, deploy: restart,
    env: {
      NODE_ENV: 'production', PORT: '3012', BIND_ADDRESS: '::',
      OWNER_DATABASE_URL: ownerDb.env.DATABASE_URL,
      OWNER_JWT_SECRET: { generator: '${{secret(64)}}', isSealed: true },
      OWNER_SERVICE_TOKEN: { generator: '${{secret(64)}}', isSealed: true },
      FRONTEND_ORIGIN: ctx.shared.FRONTEND_ORIGIN,
    },
  });
  const booking = service('booking', {
    source: source('/services/booking-service'),
    build: { builder: 'DOCKERFILE', dockerfilePath: 'Dockerfile' },
    healthcheck: '/api/v1/health', healthcheckTimeout: 120, deploy: restart,
    env: {
      NODE_ENV: 'production', PORT: '3013', BOOKING_BIND: '::',
      BOOKING_DATABASE_URL: bookingDb.env.DATABASE_URL,
      JWT_SECRET: owner.env.OWNER_JWT_SECRET, OWNER_SERVICE_TOKEN: owner.env.OWNER_SERVICE_TOKEN,
      OWNER_SERVICE_URL: 'http://owner.railway.internal:3012/api/v1',
      OWNER_TIMEOUT_MS: '1500', OWNER_RETRIES: '2', OWNER_RETRY_DELAY_MS: '200',
      OWNER_BREAKER_THRESHOLD: '5', OWNER_BREAKER_RESET_MS: '10000', BOOKING_HOLD_MINUTES: '5',
      BOOKING_RESILIENCE_MODE: 'safe',
    },
  });
  const gateway = service('gateway', {
    source: source('/services/gateway'),
    build: { builder: 'DOCKERFILE', dockerfilePath: 'Dockerfile' },
    healthcheck: '/health', healthcheckTimeout: 120, deploy: restart,
    env: {
      NODE_ENV: 'production', PORT: '8080', GATEWAY_BIND: '::',
      JWT_SECRET: owner.env.OWNER_JWT_SECRET,
      OWNER_SERVICE_URL: 'http://owner.railway.internal:3012',
      BOOKING_SERVICE_URL: 'http://booking.railway.internal:3013',
      GATEWAY_UPSTREAM_TIMEOUT_MS: '8000', GATEWAY_ALLOWED_ORIGINS: ctx.shared.FRONTEND_ORIGIN,
    },
  });
  return project(ctx.projectName ?? 'SportGround', {
    variables: { ignore: ['RAILWAY_*', 'CLOUDINARY_*', 'RESEND_*', 'EMAIL_FROM'] },
    resources: [ownerDb, bookingDb, owner, booking, gateway],
  });
});
