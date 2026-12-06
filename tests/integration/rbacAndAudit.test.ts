import { describe, expect, it } from 'vitest';
import { createCloudTestHarness } from './cloudHarness';

describe('US2 - RBAC, Ownership Isolation, Last-Admin Guard & Audit Hash Chain', () => {
  it('blocks cross-user IDOR attempts, protects last admin, redacts PII, and detects audit tampering', async () => {
    const h = await createCloudTestHarness();
    const claimantA = await h.registerAndLoginClaimant('a@example.ca');
    const claimantB = await h.registerAndLoginClaimant('b@example.ca');

    // Claimant B creates an entry
    const createB = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/entries',
      headers: {
        authorization: `Bearer ${claimantB.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({
        activityDate: '2026-12-06',
        category: 'job_application',
        organization: 'Claimant B Secret Org',
        position: 'Secret Role',
        contactMethod: 'online_portal',
        outcome: 'submitted',
        notes: 'Private note for B',
      }),
    });
    const entryB = JSON.parse(createB.body) as { id: string };

    // Claimant A attempts IDOR update & delete on Claimant B's entry
    const idorPut = await h.gatewayApp.inject({
      method: 'PUT',
      url: `/api/v1/entries/${entryB.id}`,
      headers: {
        authorization: `Bearer ${claimantA.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({
        activityDate: '2026-12-06',
        category: 'job_application',
        organization: 'Hijacked',
        position: 'Hijacked',
        contactMethod: 'online_portal',
        outcome: 'submitted',
      }),
    });
    expect(idorPut.statusCode).toBe(404);

    const idorDel = await h.gatewayApp.inject({
      method: 'DELETE',
      url: `/api/v1/entries/${entryB.id}`,
      headers: { authorization: `Bearer ${claimantA.accessToken}` },
    });
    expect(idorDel.statusCode).toBe(404);

    // Bootstrap single active admin
    const adminUser = await h.identityRepo.createUser({
      id: '77777777-7777-4777-8777-777777777777',
      email: 'soleadmin@example.ca',
      emailVerified: true,
      passwordHash: null,
      googleSub: null,
      roles: ['admin'],
      status: 'active',
    });
    const adminToken = await h.keyring.signUserAccessToken({
      sub: adminUser.id,
      roles: ['admin'],
      sid: '66666666-6666-4666-8666-666666666666',
      ver: 1,
    });

    // Cannot demote sole active admin (409 last_admin_protected)
    const demoteRes = await h.gatewayApp.inject({
      method: 'PUT',
      url: `/api/v1/admin/users/${adminUser.id}/roles`,
      headers: {
        authorization: `Bearer ${adminToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({ roles: ['claimant'] }),
    });
    expect(demoteRes.statusCode).toBe(409);

    // Inspect audit log: zero PII & hash chain valid
    const auditRes = await h.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/admin/audit-events',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(auditRes.statusCode).toBe(200);
    expect(auditRes.body).not.toContain('a@example.ca');
    expect(auditRes.body).not.toContain('Claimant B Secret Org');

    const verifyOk = await h.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/admin/audit-events/verify',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(JSON.parse(verifyOk.body)).toMatchObject({ valid: true, brokenAtSeq: null });

    // Tamper with audit event -> chain verification detects break
    h.auditRepo._tamperEventForTest(0, { reasonCode: 'tampered_reason' });
    const verifyTampered = await h.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/admin/audit-events/verify',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(JSON.parse(verifyTampered.body)).toMatchObject({ valid: false, brokenAtSeq: 1 });
  });
});
