import { Pool } from 'pg';
import {
  buildPgPoolConfig,
  createRedactingLogger,
  createServiceAuditEmitter,
  createTokenVerifier,
} from '@loghunt/contracts';
import { buildRecordsApp } from './app';
import { PgRecordsRepo } from './db';
import { createFieldCipher } from './fieldCrypto';
import { registerBackupRoutes } from './routes/backup';
import { registerInternalPurgeRoute } from './routes/internalPurge';

const port = Number(process.env.PORT ?? 3002);
const databaseUrl = process.env.DATABASE_URL;
const encKeyHex = process.env.RECORDS_ENCRYPTION_KEY_HEX;
if (!databaseUrl || !encKeyHex) {
  throw new Error('DATABASE_URL and RECORDS_ENCRYPTION_KEY_HEX are required for records-service');
}

const keyVersion = process.env.RECORDS_ENCRYPTION_KEY_VERSION ?? 'v1';
const auditServiceUrl = process.env.AUDIT_SERVICE_URL ?? 'http://audit-service:3003';
const logger = createRedactingLogger('records-service');
const pool = new Pool(
  buildPgPoolConfig(databaseUrl, {
    sslCaPem: process.env.DB_SSL_CA_PEM,
    sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED,
  }),
);
const repo = new PgRecordsRepo(pool);
const cipher = createFieldCipher({ [keyVersion]: encKeyHex }, keyVersion);
const verifier = createTokenVerifier({
  jwksUrl: process.env.JWKS_URL ?? 'http://identity-service:3001/.well-known/jwks.json',
});

const emitAudit = createServiceAuditEmitter({
  serviceName: 'records-service',
  auditServiceUrl,
  privateKeyPem: process.env.ED25519_PRIVATE_KEY_PEM,
  logger,
});

const app = buildRecordsApp({
  repo,
  cipher,
  verifier,
  emitAudit,
  extraRoutes: (instance, ctx) => {
    registerBackupRoutes(instance, ctx);
    registerInternalPurgeRoute(instance, ctx);
  },
});

await app.listen({ port, host: '0.0.0.0' });
