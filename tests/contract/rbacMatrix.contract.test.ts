import { describe, expect, it } from 'vitest';
import { createCloudTestHarness } from '../integration/cloudHarness';

describe('RBAC Matrix Contract', () => {
  it('enforces claimant vs privacy-restricted admin permissions across all protected endpoints', async () => {
    const h = await createCloudTestHarness();
    const claimant = await h.registerAndLoginClaimant('claimant@example.ca');

    // Bootstrap an admin account in identity_db
    const adminUser = await h.identityRepo.createUser({
      id: '99999999-9999-4999-8999-999999999999',
      email: 'admin@example.ca',
      emailVerified: true,
      passwordHash: null,
      googleSub: null,
      roles: ['admin'],
      status: 'active',
    });
    const adminToken = await h.keyring.signUserAccessToken({
      sub: adminUser.id,
      roles: ['admin'],
      sid: '88888888-8888-4888-8888-888888888888',
      ver: 1,
    });

    // Claimant allowed on /entries & /backup, denied on /admin/*
    expect(
      (
        await h.gatewayApp.inject({
          method: 'GET',
          url: '/api/v1/entries',
          headers: { authorization: `Bearer ${claimant.accessToken}` },
        })
      ).statusCode,
    ).toBe(200);

    expect(
      (
        await h.gatewayApp.inject({
          method: 'GET',
          url: '/api/v1/admin/users',
          headers: { authorization: `Bearer ${claimant.accessToken}` },
        })
      ).statusCode,
    ).toBe(403);

    expect(
      (
        await h.gatewayApp.inject({
          method: 'GET',
          url: '/api/v1/admin/audit-events',
          headers: { authorization: `Bearer ${claimant.accessToken}` },
        })
      ).statusCode,
    ).toBe(403);

    // Admin allowed on /admin/*, strictly DENIED (403) on /entries and /backup/*
    expect(
      (
        await h.gatewayApp.inject({
          method: 'GET',
          url: '/api/v1/admin/users',
          headers: { authorization: `Bearer ${adminToken}` },
        })
      ).statusCode,
    ).toBe(200);

    expect(
      (
        await h.gatewayApp.inject({
          method: 'GET',
          url: '/api/v1/entries',
          headers: { authorization: `Bearer ${adminToken}` },
        })
      ).statusCode,
    ).toBe(403);

    expect(
      (
        await h.gatewayApp.inject({
          method: 'GET',
          url: '/api/v1/backup/export',
          headers: { authorization: `Bearer ${adminToken}` },
        })
      ).statusCode,
    ).toBe(403);
  });
});
