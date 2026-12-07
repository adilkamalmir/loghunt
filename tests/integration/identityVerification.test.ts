import { describe, expect, it } from 'vitest';
import { createCloudTestHarness } from './cloudHarness';

describe('Pre-Activation Email Verification', () => {
  it('keeps newly registered accounts pending until email verification completes and supports resend', async () => {
    const h = await createCloudTestHarness();
    const email = 'verify-flow@example.ca';
    const password = 'StrongPassword123!';

    const regRes = await h.gatewayApp.inject({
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
    expect(regRes.statusCode).toBe(202);
    expect(JSON.parse(regRes.body)).toMatchObject({ accepted: true, autoVerified: false });

    // Account is pending verification: login must fail closed with 403 email_not_verified
    const unverifiedLogin = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password }),
    });
    expect(unverifiedLogin.statusCode).toBe(403);
    expect(JSON.parse(unverifiedLogin.body)).toMatchObject({ code: 'email_not_verified' });

    const firstMail = h.mailer.sent.find((m) => m.to === email)!;
    expect(firstMail?.actionUrl).toBeTruthy();
    const token = new URL(firstMail.actionUrl!).searchParams.get('verifyEmailToken')!;

    // Verify email activates account
    const verifyRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ token }),
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(JSON.parse(verifyRes.body)).toEqual({ verified: true });

    // Reusing the same verification token must fail
    const replayRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ token }),
    });
    expect(replayRes.statusCode).toBe(400);

    // Login now succeeds
    const activeLogin = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password }),
    });
    expect(activeLogin.statusCode).toBe(200);
  });

  it('allows resending verification email for unverified account and rejects invalid tokens', async () => {
    const h = await createCloudTestHarness();
    const email = 'resend-flow@example.ca';

    await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        email,
        password: 'StrongPassword123!',
        consentAccepted: true,
        consentPolicyVersion: '2026-12-v1',
      }),
    });

    const resendRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email/resend',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email }),
    });
    expect(resendRes.statusCode).toBe(202);
    expect(h.mailer.sent.filter((m) => m.to === email)).toHaveLength(2);

    const badVerify = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ token: 'invalid-token-value-123456' }),
    });
    expect(badVerify.statusCode).toBe(400);
  });
});
