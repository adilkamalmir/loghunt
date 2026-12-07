import { Pool } from 'pg';
import { buildPgPoolConfig, createTokenVerifier } from '@loghunt/contracts';
import { buildAuditApp } from './app';
import { PgAuditRepo } from './db';

const port = Number(process.env.PORT ?? 3003);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required for audit-service');
}

const pool = new Pool(
  buildPgPoolConfig(databaseUrl, {
    sslCaPem: process.env.DB_SSL_CA_PEM,
    sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED,
  }),
);
const repo = new PgAuditRepo(pool);
const verifier = createTokenVerifier({
  jwksUrl: process.env.JWKS_URL ?? 'http://identity-service:3001/.well-known/jwks.json',
});

const app = buildAuditApp({ repo, verifier });
await app.listen({ port, host: '0.0.0.0' });
