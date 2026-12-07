import { describe, expect, it } from 'vitest';
import { createCloudTestHarness } from './cloudHarness';

describe('Inbound email forwarding integration', () => {
  it('supports alias lifecycle, auto-logging complete forwards, staging incomplete/duplicate/SIN forwards, and rejecting unauthorized requests', async () => {
    const harness = await createCloudTestHarness();
    const claimant = await harness.registerAndLoginClaimant('forwarder@example.ca');

    // 1. Enable forwarding alias
    const enableRes = await harness.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/auth/forwarding-alias',
      headers: { authorization: `Bearer ${claimant.accessToken}` },
    });
    expect(enableRes.statusCode).toBe(200);
    const aliasBody = JSON.parse(enableRes.body) as { enabled: boolean; forwardingAddress: string };
    expect(aliasBody.enabled).toBe(true);
    const aliasToken = aliasBody.forwardingAddress.split('+')[1].split('@')[0];

    // 2. Reject invalid webhook secret (401)
    const badSecretRes = await harness.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/inbound/email',
      headers: {
        'content-type': 'application/json',
        'x-loghunt-inbound-secret': 'wrong-secret',
      },
      payload: JSON.stringify({
        recipientAlias: aliasToken,
        senderEmail: 'forwarder@example.ca',
        spfPass: true,
        dkimPass: true,
        subject: 'Thank you for applying to Developer at Northwind',
        receivedAt: '2026-12-06T12:00:00Z',
        textBody: 'Applied via LinkedIn.',
      }),
    });
    expect(badSecretRes.statusCode).toBe(401);

    // 3. Reject mismatched sender with non-leaking 202
    const wrongSenderRes = await harness.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/inbound/email',
      headers: {
        'content-type': 'application/json',
        'x-loghunt-inbound-secret': harness.inboundSecret,
      },
      payload: JSON.stringify({
        recipientAlias: aliasToken,
        senderEmail: 'attacker@example.com',
        spfPass: true,
        dkimPass: true,
        subject: 'Thank you for applying to Developer at Northwind',
        receivedAt: '2026-12-06T12:00:00Z',
        textBody: 'Applied via LinkedIn.',
      }),
    });
    expect(wrongSenderRes.statusCode).toBe(202);

    // 4. Complete unique forward -> auto-logs immediately
    const autoLogRes = await harness.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/inbound/email',
      headers: {
        'content-type': 'application/json',
        'x-loghunt-inbound-secret': harness.inboundSecret,
      },
      payload: JSON.stringify({
        recipientAlias: aliasToken,
        senderEmail: 'forwarder@example.ca',
        spfPass: true,
        dkimPass: true,
        subject: 'Thank you for applying to Developer at Northwind',
        receivedAt: '2026-12-06T12:00:00Z',
        textBody: 'Applied via LinkedIn. https://northwind.example.com/jobs/1',
      }),
    });
    expect(autoLogRes.statusCode).toBe(201);

    // 5. Same forward again -> duplicateWarning stages a draft instead of auto-logging
    const dupRes = await harness.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/inbound/email',
      headers: {
        'content-type': 'application/json',
        'x-loghunt-inbound-secret': harness.inboundSecret,
      },
      payload: JSON.stringify({
        recipientAlias: aliasToken,
        senderEmail: 'forwarder@example.ca',
        spfPass: true,
        dkimPass: true,
        subject: 'Thank you for applying to Developer at Northwind',
        receivedAt: '2026-12-06T12:00:00Z',
        textBody: 'Applied via LinkedIn.',
      }),
    });
    expect(dupRes.statusCode).toBe(202);

    const draftsRes = await harness.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/records/email-drafts',
      headers: { authorization: `Bearer ${claimant.accessToken}` },
    });
    expect(draftsRes.statusCode).toBe(200);
    const draftsJson = JSON.parse(draftsRes.body) as {
      drafts: Array<{ id: string; duplicateWarning: boolean; sinRedactedWarning: boolean }>;
    };
    expect(draftsJson.drafts).toHaveLength(1);
    expect(draftsJson.drafts[0].duplicateWarning).toBe(true);

    // 6. SIN in email -> stripped/redacted and staged with sinRedactedWarning
    const sinRes = await harness.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/inbound/email',
      headers: {
        'content-type': 'application/json',
        'x-loghunt-inbound-secret': harness.inboundSecret,
      },
      payload: JSON.stringify({
        recipientAlias: aliasToken,
        senderEmail: 'forwarder@example.ca',
        spfPass: true,
        dkimPass: true,
        subject: 'Thank you for applying to Clerk 123-456-789 at Contoso',
        receivedAt: '2026-12-06T12:00:00Z',
        textBody: 'Application received.',
      }),
    });
    expect(sinRes.statusCode).toBe(202);

    const draftsAfterSin = JSON.parse(
      (
        await harness.gatewayApp.inject({
          method: 'GET',
          url: '/api/v1/records/email-drafts',
          headers: { authorization: `Bearer ${claimant.accessToken}` },
        })
      ).body,
    ) as { drafts: Array<{ id: string; sinRedactedWarning: boolean; organization: string }> };
    expect(draftsAfterSin.drafts.some((d) => d.sinRedactedWarning && d.organization === 'Contoso')).toBe(
      true,
    );
  });
});
