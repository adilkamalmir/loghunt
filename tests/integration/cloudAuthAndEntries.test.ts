import { describe, expect, it } from 'vitest';
import { createCloudTestHarness } from './cloudHarness';

describe('US1 - Multi-Method Auth & Encrypted Cloud EI Records', () => {
  it('supports email+password registration, verification, encrypted CRUD, and server-side SIN rejection', async () => {
    const h = await createCloudTestHarness();

    // Unauthenticated call denied closed
    const unauth = await h.gatewayApp.inject({ method: 'GET', url: '/api/v1/entries' });
    expect(unauth.statusCode).toBe(401);

    // Non-enumerating login failure
    const badLogin = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email: 'nobody@example.ca', password: 'WrongPassword123!' }),
    });
    expect(badLogin.statusCode).toBe(401);

    const session = await h.registerAndLoginClaimant('claimant1@example.ca');

    // Create encrypted cloud entry
    const createRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({
        activityDate: '2026-12-06',
        category: 'job_application',
        organization: 'Ottawa Transit Corp',
        position: 'Operations Planner',
        contactMethod: 'online_portal',
        contactMethodDetail: '',
        contactInfo: 'hr@transit.ca',
        jobUrl: 'https://transit.ca/jobs/9',
        outcome: 'submitted',
        notes: 'Private application note',
      }),
    });
    expect(createRes.statusCode).toBe(201);
    const created = JSON.parse(createRes.body) as { id: string; organization: string };
    expect(created.organization).toBe('Ottawa Transit Corp');

    // Verify stored row in records_db is encrypted (zero plaintext employer or notes)
    const rawRows = await h.recordsRepo.listAllByOwner(session.user.id);
    expect(rawRows).toHaveLength(1);
    expect(rawRows[0].encryptedPayload).not.toContain('Ottawa Transit Corp');
    expect(rawRows[0].encryptedPayload).not.toContain('Private application note');

    // Verify server-side SIN rejection
    const sinRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({
        activityDate: '2026-12-06',
        category: 'job_application',
        organization: 'Test Corp',
        position: 'Role',
        contactMethod: 'online_portal',
        outcome: 'submitted',
        notes: 'My SIN is 123-456-789',
      }),
    });
    expect(sinRes.statusCode).toBe(400);
    expect((await h.recordsRepo.listAllByOwner(session.user.id))).toHaveLength(1);
  });

  it('supports single-use magic link and blocks replay', async () => {
    const h = await createCloudTestHarness();
    const reqRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/magic-link/request',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        email: 'magic@example.ca',
        consentAccepted: true,
        consentPolicyVersion: '2026-12-v1',
      }),
    });
    expect(reqRes.statusCode).toBe(202);

    const email = h.mailer.sent.find((m) => m.to === 'magic@example.ca')!;
    const magicToken = new URL(email.actionUrl!).searchParams.get('magicToken')!;

    const verify1 = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/magic-link/verify',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ token: magicToken }),
    });
    expect(verify1.statusCode).toBe(200);

    // Replay of same magic link must fail closed
    const verify2 = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/magic-link/verify',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ token: magicToken }),
    });
    expect(verify2.statusCode).toBe(401);
  });

  it('blocks Google OIDC sign-in when email_verified is false', async () => {
    const h = await createCloudTestHarness({
      googleOidc: {
        buildAuthorizationUrl: ({ state }) => `https://accounts.google.com/auth?state=${state}`,
        exchangeCodeAndVerifyIdToken: async () => ({
          sub: 'google-sub-unverified',
          email: 'unverified@example.ca',
          emailVerified: false,
        }),
      },
    });

    const startRes = await h.gatewayApp.inject({ method: 'GET', url: '/api/v1/auth/google/start' });
    expect(startRes.statusCode).toBe(302);
    const location = new URL(String(startRes.headers.location));
    const state = location.searchParams.get('state')!;
    const setCookieHeader = String(startRes.headers['set-cookie']);
    const cookiePair = setCookieHeader.split(';')[0];

    const cbRes = await h.gatewayApp.inject({
      method: 'GET',
      url: `/api/v1/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`,
      headers: { cookie: cookiePair },
    });
    expect(cbRes.statusCode).toBe(403);
  });
});
