import { createTokenVerifier, type AuditEventInput } from '@loghunt/contracts';
import { buildAuditApp } from '../../services/audit-service/src/app';
import { InMemoryAuditRepo } from '../../services/audit-service/src/db';
import { buildGatewayApp } from '../../services/api-gateway/src/app';
import { ResilientServiceProxy, type DownstreamFetcher } from '../../services/api-gateway/src/proxy';
import { registerGatewayRoutes } from '../../services/api-gateway/src/routes';
import { buildIdentityApp } from '../../services/identity-service/src/app';
import { createIdentityKeyring } from '../../services/identity-service/src/crypto';
import { InMemoryIdentityRepo } from '../../services/identity-service/src/db';
import type { GoogleOidcProvider } from '../../services/identity-service/src/googleOidc';
import { InMemoryMailer } from '../../services/identity-service/src/mailer';
import { registerAccountRoutes } from '../../services/identity-service/src/routes/account';
import { registerAdminUserRoutes } from '../../services/identity-service/src/routes/adminUsers';
import { buildRecordsApp } from '../../services/records-service/src/app';
import { InMemoryRecordsRepo } from '../../services/records-service/src/db';
import { createFieldCipher } from '../../services/records-service/src/fieldCrypto';
import { registerBackupRoutes } from '../../services/records-service/src/routes/backup';
import { registerInternalPurgeRoute } from '../../services/records-service/src/routes/internalPurge';

function makeInjectFetcher(app: {
  inject: (opts: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    payload?: string;
  }) => Promise<{ statusCode: number; headers: Record<string, string | string[] | undefined>; body: string }>;
}): DownstreamFetcher {
  return async (url, init) => {
    const parsed = new URL(url);
    const res = await app.inject({
      method: init.method,
      url: `${parsed.pathname}${parsed.search}`,
      headers: init.headers,
      payload: init.body,
    });
    const cleanHeaders: Record<string, string | string[]> = {};
    for (const [k, v] of Object.entries(res.headers)) {
      if (v !== undefined) {
        cleanHeaders[k] = v;
      }
    }
    return {
      status: res.statusCode,
      headers: cleanHeaders,
      body: res.body,
    };
  };
}

export async function createCloudTestHarness(options: { googleOidc?: GoogleOidcProvider } = {}) {
  const keyring = await createIdentityKeyring();
  const jwks = await keyring.getPublicJwks();
  const verifier = createTokenVerifier({ localJwks: jwks });

  const identityRepo = new InMemoryIdentityRepo();
  const recordsRepo = new InMemoryRecordsRepo();
  const auditRepo = new InMemoryAuditRepo();
  const mailer = new InMemoryMailer();
  const cipher = createFieldCipher(
    { v1: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' },
    'v1',
  );

  const auditApp = buildAuditApp({ repo: auditRepo, verifier });

  const emitAudit = async (event: AuditEventInput) => {
    const svcToken = await keyring.signServiceToken({
      subject: event.sourceService,
      audience: 'audit-service',
      scope: 'audit:write',
    });
    await auditApp.inject({
      method: 'POST',
      url: '/internal/v1/audit-events',
      headers: {
        authorization: `Bearer ${svcToken}`,
        'content-type': 'application/json',
        'x-correlation-id': event.correlationId,
      },
      payload: JSON.stringify(event),
    });
  };

  const inboundSecret = 'test-inbound-secret';

  const recordsApp = buildRecordsApp({
    repo: recordsRepo,
    cipher,
    verifier,
    emitAudit,
    inboundSecret,
    extraRoutes: (instance, ctx) => {
      registerBackupRoutes(instance, ctx);
      registerInternalPurgeRoute(instance, ctx);
    },
  });

  const purgeUserRecords = async (userId: string, correlationId: string) => {
    const svcToken = await keyring.signServiceToken({
      subject: 'identity-service',
      audience: 'records-service',
      scope: 'records:purge',
    });
    const res = await recordsApp.inject({
      method: 'DELETE',
      url: `/internal/v1/users/${userId}/records`,
      headers: {
        authorization: `Bearer ${svcToken}`,
        'x-correlation-id': correlationId,
      },
    });
    if (res.statusCode !== 200) {
      throw new Error(`Purge failed with ${res.statusCode}`);
    }
  };

  const identityApp = await buildIdentityApp({
    repo: identityRepo,
    keyring,
    mailer,
    emitAudit,
    purgeUserRecords,
    googleOidc: options.googleOidc,
    inboundSecret,
    extraRoutes: (instance, ctx) => {
      registerAccountRoutes(instance, ctx);
      registerAdminUserRoutes(instance, ctx);
    },
  });

  const gatewayApp = buildGatewayApp({
    verifier,
    registerRoutes: (instance, v) =>
      registerGatewayRoutes(instance, {
        verifier: v,
        identityProxy: new ResilientServiceProxy(
          'identity-service',
          'http://identity-service:3001',
          makeInjectFetcher(identityApp),
        ),
        recordsProxy: new ResilientServiceProxy(
          'records-service',
          'http://records-service:3002',
          makeInjectFetcher(recordsApp),
        ),
        auditProxy: new ResilientServiceProxy(
          'audit-service',
          'http://audit-service:3003',
          makeInjectFetcher(auditApp),
        ),
        emitAudit,
        inboundSecret,
      }),
  });

  async function registerAndLoginClaimant(email: string, password: string = 'StrongPassword123!') {
    await gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        email,
        password,
        consentAccepted: true,
        consentPolicyVersion: '2026-12-v1',
      }),
    });
    const sent = mailer.sent.filter((m) => m.to === email.toLowerCase()).pop();
    if (sent?.actionUrl) {
      const verifyToken = new URL(sent.actionUrl).searchParams.get('verifyEmailToken')!;
      await gatewayApp.inject({
        method: 'POST',
        url: '/api/v1/auth/verify-email',
        headers: { 'content-type': 'application/json' },
        payload: JSON.stringify({ token: verifyToken }),
      });
    }
    const loginRes = await gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password }),
    });
    return JSON.parse(loginRes.body) as {
      accessToken: string;
      user: { id: string; roles: string[] };
    };
  }

  return {
    gatewayApp,
    identityApp,
    recordsApp,
    auditApp,
    identityRepo,
    recordsRepo,
    auditRepo,
    mailer,
    keyring,
    inboundSecret,
    registerAndLoginClaimant,
  };
}
