import { describe, expect, it } from 'vitest';
import { createCloudTestHarness } from './cloudHarness';

describe('US4 - Explicit Consent, Session Revocation & Permanent Account Deletion', () => {
  it('blocks registration without consent, revokes all sessions, and purges account + encrypted records', async () => {
    const h = await createCloudTestHarness();

    // Missing consent rejected (400)
    const noConsent = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        email: 'noconsent@example.ca',
        password: 'StrongPassword123!',
        consentAccepted: false,
        consentPolicyVersion: '2026-12-v1',
      }),
    });
    expect(noConsent.statusCode).toBe(400);

    // Register, verify, login, and create an entry
    const session = await h.registerAndLoginClaimant('privacy@example.ca');
    await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({
        activityDate: '2026-12-06',
        category: 'job_application',
        organization: 'DeleteMe Corp',
        position: 'Analyst',
        contactMethod: 'online_portal',
        outcome: 'submitted',
      }),
    });
    expect(await h.recordsRepo.listAllByOwner(session.user.id)).toHaveLength(1);

    // Logout all devices invalidates tokenVersion immediately on /account
    const logoutAll = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/logout-all',
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    expect(logoutAll.statusCode).toBe(204);

    const staleAccountCall = await h.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/account',
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    expect(staleAccountCall.statusCode).toBe(401);

    // Re-login and permanently delete account
    const reLogin = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email: 'privacy@example.ca', password: 'StrongPassword123!' }),
    });
    const freshSession = JSON.parse(reLogin.body) as { accessToken: string };

    const delRes = await h.gatewayApp.inject({
      method: 'DELETE',
      url: '/api/v1/account',
      headers: { authorization: `Bearer ${freshSession.accessToken}` },
    });
    expect(delRes.statusCode).toBe(204);

    // Verify 0 rows remain in records_db and identity_db
    expect(await h.recordsRepo.listAllByOwner(session.user.id)).toHaveLength(0);
    expect(await h.identityRepo.findUserById(session.user.id)).toBeNull();

    // Verify redacted account.deleted event recorded in audit_db
    const events = await h.auditRepo.listAllOrdered();
    expect(events.some((e) => e.eventType === 'account.deleted')).toBe(true);
    expect(JSON.stringify(events)).not.toContain('privacy@example.ca');
    expect(JSON.stringify(events)).not.toContain('DeleteMe Corp');
  });
});
