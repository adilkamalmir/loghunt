import { describe, expect, it } from 'vitest';
import { createCloudTestHarness } from './cloudHarness';

describe('Re-registering an unverified account', () => {
  it('dispatches a fresh verification email and updates pending password when re-registering an unverified email', async () => {
    const h = await createCloudTestHarness();
    const email = 'pending-retry@example.ca';
    const firstPassword = 'FirstPassword123!';
    const secondPassword = 'SecondPassword456!';

    const firstReg = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        email,
        password: firstPassword,
        consentAccepted: true,
        consentPolicyVersion: '2026-12-v1',
      }),
    });
    expect(firstReg.statusCode).toBe(202);
    expect(h.mailer.sent.filter((m) => m.to === email)).toHaveLength(1);

    // Re-register with the same unverified email and a new password
    const secondReg = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        email,
        password: secondPassword,
        consentAccepted: true,
        consentPolicyVersion: '2026-12-v1',
      }),
    });
    expect(secondReg.statusCode).toBe(202);

    const sentEmails = h.mailer.sent.filter((m) => m.to === email);
    expect(sentEmails).toHaveLength(2);

    const latestToken = new URL(sentEmails[1]!.actionUrl!).searchParams.get('verifyEmailToken')!;
    const verifyRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ token: latestToken }),
    });
    expect(verifyRes.statusCode).toBe(200);

    // Latest password succeeds; old unverified password is rejected
    const oldLogin = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password: firstPassword }),
    });
    expect(oldLogin.statusCode).toBe(401);

    const newLogin = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password: secondPassword }),
    });
    expect(newLogin.statusCode).toBe(200);
  });

  it('does not send verification email or overwrite password when email is already verified', async () => {
    const h = await createCloudTestHarness();
    const email = 'already-active@example.ca';
    const password = 'ActivePassword123!';

    await h.gatewayApp.inject({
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
    const token = new URL(h.mailer.sent[0]!.actionUrl!).searchParams.get('verifyEmailToken')!;
    await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ token }),
    });

    const dupReg = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        email,
        password: 'AttackerPassword999!',
        consentAccepted: true,
        consentPolicyVersion: '2026-12-v1',
      }),
    });
    expect(dupReg.statusCode).toBe(202);
    expect(h.mailer.sent.filter((m) => m.to === email)).toHaveLength(1);

    const loginRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email, password }),
    });
    expect(loginRes.statusCode).toBe(200);
  });
});
