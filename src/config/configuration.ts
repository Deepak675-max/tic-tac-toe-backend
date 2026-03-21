export default () => ({
  port: parseInt(process.env.PORT ?? '3000', 10),
  database: {
    host: process.env.DATABASE_HOST ?? 'localhost',
    port: parseInt(process.env.DATABASE_PORT ?? '5432', 10),
    username: process.env.DATABASE_USER ?? 'lila',
    password: process.env.DATABASE_PASSWORD ?? 'lila',
    name: process.env.DATABASE_NAME ?? 'tictactoe',
    /** Set true for most cloud Postgres (Neon, Supabase, RDS, etc.) — uses TLS */
    ssl:
      process.env.DATABASE_SSL === 'true' ||
      process.env.DATABASE_SSL === '1' ||
      process.env.PGSSLMODE === 'require',
    /** When ssl is true: default false (common for Neon/RDS); set true to verify server cert */
    sslRejectUnauthorized:
      process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true' ||
      process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === '1',
  },
  redis: {
    /** If set (e.g. Redis Cloud `rediss://...`), host/port/password below are ignored */
    url: process.env.REDIS_URL?.trim() || undefined,
    host: process.env.REDIS_HOST ?? 'localhost',
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    username: process.env.REDIS_USERNAME || undefined,
    tls: process.env.REDIS_TLS === 'true' || process.env.REDIS_TLS === '1',
  },
  jwt: {
    secret: process.env.JWT_SECRET ?? 'dev-secret-change-me',
    /** Seconds (default 7 days) */
    expiresSeconds: parseInt(process.env.JWT_EXPIRES_SECONDS ?? '604800', 10),
  },
  typeorm: {
    synchronize: process.env.TYPEORM_SYNC !== 'false',
  },
});
