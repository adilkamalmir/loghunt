import { Pool } from 'pg';
import { buildPgPoolConfig, type AuditEventInput } from '@loghunt/contracts';
import { buildIdentityApp } from './app';
import { createIdentityKeyring } from './crypto';
import { PgIdentityRepo } from './db';
import { createGoogleIdentityProvider } from './googleIdentity';
import { createGoogleOidcProvider } from './googleOidc';
import { createDisabledMailer, createSmtpMailer } from './mailer';
import { registerAccountRoutes } from './routes/account';
import { registerAdminUserRoutes } from './routes/adminUsers';

const port = Number(process.env.PORT ?? 3001);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required for identity-service');
}

const pool = new Pool(
  buildPgPoolConfig(databaseUrl, {
    sslCaPem: process.env.DB_SSL_CA_PEM,
    sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED,
  }),
);
const repo = new PgIdentityRepo(pool);
const keyring = await createIdentityKeyring(process.env.ED25519_PRIVATE_KEY_PEM);
const smtpHost = process.env.SMTP_HOST?.trim();
const mailerDisabled =
  process.env.MAILER_MODE === 'disabled' ||
  !smtpHost ||
  smtpHost === 'smtp.example.ca';

const mailer = mailerDisabled
  ? createDisabledMailer()
  : createSmtpMailer({
      host: smtpHost,
      port: Number(process.env.SMTP_PORT ?? 1025),
      from: process.env.SMTP_FROM ?? 'no-reply@loghunt.local',
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
      secure: process.env.SMTP_SECURE === 'true',
    });

// Email-based account creation always requires email verification before activation (FR-005).
const emailVerificationRequired = true;

const recordsServiceUrl = process.env.RECORDS_SERVICE_URL ?? 'http://records-service:3002';
const auditServiceUrl = process.env.AUDIT_SERVICE_URL ?? 'http://audit-service:3003';

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
const googleOidc =
  googleClientId && googleClientSecret
    ? createGoogleOidcProvider({
        clientId: googleClientId,
        clientSecret: googleClientSecret,
        redirectUri:
          process.env.GOOGLE_REDIRECT_URI ?? 'http://localhost:8080/api/v1/auth/google/callback',
      })
    : undefined;

const googleIdentityApiKey = process.env.IDENTITY_PLATFORM_API_KEY?.trim();
const googleIdentity = googleIdentityApiKey
  ? createGoogleIdentityProvider({ apiKey: googleIdentityApiKey })
  : undefined;

const emitAudit = async (event: AuditEventInput) => {
  try {
    const token = await keyring.signServiceToken({
      subject: 'identity-service',
      audience: 'audit-service',
      scope: 'audit:write',
    });
    await fetch(`${auditServiceUrl}/internal/v1/audit-events`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-correlation-id': event.correlationId,
      },
      body: JSON.stringify(event),
    });
  } catch {
    // Non-fatal in background audit dispatch
  }
};

const purgeUserRecords = async (userId: string, correlationId: string) => {
  const token = await keyring.signServiceToken({
    subject: 'identity-service',
    audience: 'records-service',
    scope: 'records:purge',
  });
  const res = await fetch(`${recordsServiceUrl}/internal/v1/users/${encodeURIComponent(userId)}/records`, {
    method: 'DELETE',
    headers: {
      authorization: `Bearer ${token}`,
      'x-correlation-id': correlationId,
    },
  });
  if (!res.ok) {
    throw new Error('Failed to purge user records');
  }
};

const app = await buildIdentityApp({
  repo,
  keyring,
  mailer,
  emitAudit,
  purgeUserRecords,
  appBaseUrl: process.env.APP_BASE_URL ?? 'http://localhost:8080',
  isProd: process.env.NODE_ENV === 'production',
  emailVerificationRequired,
  googleOidc,
  googleIdentity,
  extraRoutes: (instance, ctx) => {
    registerAccountRoutes(instance, ctx);
    registerAdminUserRoutes(instance, ctx);
  },
});

await app.listen({ port, host: '0.0.0.0' });
