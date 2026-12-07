import { describe, expect, it, vi } from 'vitest';
import { InMemoryAuditRepo } from '../../services/audit-service/src/db';
import { buildAuditApp } from '../../services/audit-service/src/app';
import { buildGatewayApp } from '../../services/api-gateway/src/app';
import { ResilientServiceProxy, type DownstreamFetcher } from '../../services/api-gateway/src/proxy';
import { registerGatewayRoutes } from '../../services/api-gateway/src/routes';
import { buildIdentityApp } from '../../services/identity-service/src/app';
import { createIdentityKeyring } from '../../services/identity-service/src/crypto';
import { InMemoryIdentityRepo } from '../../services/identity-service/src/db';
import {
  GoogleIdentityError,
  type GoogleIdentityProvider,
} from '../../services/identity-service/src/googleIdentity';
import { createDisabledMailer } from '../../services/identity-service/src/mailer';
import { registerAccountRoutes } from '../../services/identity-service/src/routes/account';
import { registerAdminUserRoutes } from '../../services/identity-service/src/routes/adminUsers';
import { InMemoryRecordsRepo } from '../../services/records-service/src/db';
import { buildRecordsApp } from '../../services/records-service/src/app';
import { createTokenVerifier } from '@loghunt/contracts';

async function createGoogleIdentityHarness() {
  const keyring = await createIdentityKeyring();
  const jwks = await keyring.getPublicJwks();
  const verifier = createTokenVerifier({ localJwks: jwks });

  const identityRepo = new InMemoryIdentityRepo();
  const recordsRepo = new InMemoryRecordsRepo();
  const auditRepo = new InMemoryAuditRepo();

  const users = new Map<string, { email: string; password: string; verified: boolean }>();
  const oobCodes = new Map<string, string>();
  const sentEmails: Array<{ email: string; oobCode: string }> = [];

  const googleIdentity: GoogleIdentityProvider = {
    signUpWithEmail: vi.fn(async (email: string, password: string) => {
      if (users.has(email)) {
        throw new GoogleIdentityError('EMAIL_EXISTS');
      }
      users.set(email, { email, password, verified: false });
      return { localId: `g-${email}`, email, idToken: `tok:${email}`, emailVerified: false };
    }),
    sendVerificationEmail: vi.fn(async (idToken: string) => {
      const email = idToken.replace(/^tok:/, '');
      const code = `oob-${sentEmails.length + 1}-${email}`;
      oobCodes.set(code, email);
      sentEmails.push({ email, oobCode: code });
    }),
    confirmEmailVerification: vi.fn(async (oobCode: string) => {
      const email = oobCodes.get(oobCode);
      if (!email || !users.has(email)) {
        throw new GoogleIdentityError('INVALID_OOB_CODE');
      }
      oobCodes.delete(oobCode);
      users.get(email)!.verified = true;
      return { email, emailVerified: true };
    }),
    signInWithPassword: vi.fn(async (email: string, password: string) => {
      const u = users.get(email);
      if (!u || u.password !== password) {
        throw new GoogleIdentityError('INVALID_LOGIN_CREDENTIALS');
      }
      return { localId: `g-${email}`, email, idToken: `tok:${email}`, emailVerified: u.verified };
    }),
    updatePassword: vi.fn(async (idToken: string, newPassword: string) => {
      const email = idToken.replace(/^tok:/, '');
      const u = users.get(email);
      if (!u) {
        throw new GoogleIdentityError('USER_NOT_FOUND');
      }
      u.password = newPassword;
    }),
  };

  const auditApp = await buildAuditApp({ repo: auditRepo, verifier });
  const recordsApp = await buildRecordsApp({ repo: recordsRepo, verifier });
  const identityApp = await buildIdentityApp({
    repo: identityRepo,
    keyring,
    mailer: createDisabledMailer(),
    appBaseUrl: 'https://adilkamalmir.github.io/loghunt',
    emailVerificationRequired: true,
    googleIdentity,
    emitAudit: async (event) => {
      const token = await keyring.signServiceToken({
        subject: 'identity-service',
        audience: 'audit-service',
        scope: 'audit:write',
      });
      await auditApp.inject({
        method: 'POST',
        url: '/internal/v1/audit-events',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-correlation-id': event.correlationId,
        },
        payload: JSON.stringify(event),
      });
    },
    extraRoutes: (app, ctx) => {
      registerAccountRoutes(app, ctx);
      registerAdminUserRoutes(app, ctx);
    },
  });

  const makeInjectFetcher = (target: typeof identityApp): DownstreamFetcher =>
    async (url, init) => {
      const parsed = new URL(url);
      const res = await target.inject({
        method: init?.method ?? 'GET',
        url: `${parsed.pathname}${parsed.search}`,
        headers: init?.headers as Record<string, string>,
        payload: typeof init?.body === 'string' ? init.body : undefined,
      });
      return new Response(res.body, {
        status: res.statusCode,
        headers: res.headers as Record<string, string>,
      });
    };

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
      }),
  });

  return { gatewayApp, googleIdentity, sentEmails, users };
}

describe('Google Identity Service Email Verification & Password Sync', () => {
  it('registers via Google Identity with disabled SMTP mailer, blocks unverified login, activates via oobCode, and syncs password change', async () => {
    const h = await createGoogleIdentityHarness();
    const email = 'guser@example.ca';
    const password = 'InitialGooglePass123!';
    const nextPassword = 'UpdatedGooglePass456!';

    const regRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        email,
        password,
        consentAccepted: true,
        consentPolicyVersion: '2026-01',
      }),
    });
    expect(regRes.statusCode).toBe(202);
    expect(h.sentEmails).toHaveLength(1);

    // Unverified login blocked
    const blocked = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password }),
    });
    expect(blocked.statusCode).toBe(403);
    expect(JSON.parse(blocked.body)).toMatchObject({ code: 'email_not_verified' });

    // Resend verification email
    const resend = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email/resend',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password }),
    });
    expect(resend.statusCode).toBe(202);
    expect(h.sentEmails).toHaveLength(2);

    // Confirm via oobCode
    const oobCode = h.sentEmails[1].oobCode;
    const verifyRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ token: oobCode }),
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(JSON.parse(verifyRes.body)).toEqual({ verified: true });

    // Login succeeds
    const loginRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password }),
    });
    expect(loginRes.statusCode).toBe(200);
    const { accessToken } = JSON.parse(loginRes.body) as { accessToken: string };

    // Change password syncs to Google Identity
    const pwRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({ currentPassword: password, newPassword: nextPassword }),
    });
    expect(pwRes.statusCode).toBe(200);
    expect(h.users.get(email)?.password).toBe(nextPassword);
  });

  it('auto-activates local pending account on login when user verified via Google-hosted email link', async () => {
    const h = await createGoogleIdentityHarness();
    const email = 'ghosted@example.ca';
    const password = 'InitialGooglePass123!';

    await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        email,
        password,
        consentAccepted: true,
        consentPolicyVersion: '2026-01',
      }),
    });

    // Simulate user clicking Google-hosted verification page directly
    h.users.get(email)!.verified = true;

    const loginRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password }),
    });
    expect(loginRes.statusCode).toBe(200);
  });
});
