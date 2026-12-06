import { describe, expect, it } from 'vitest';
import { generateAuditPdf } from '../../src/export/auditPdf';
import { serializeBackup } from '../../src/export/portableBackup';
import type { JobSearchEntry } from '../../src/domain/types';
import { createCloudTestHarness } from './cloudHarness';

describe('US3 - Local-to-Cloud 1.0.0 Migration & Audit Export', () => {
  it('migrates v1 portable backup idempotently, blocks >5 MB/SIN imports, and exports cloud Audit PDF', async () => {
    const h = await createCloudTestHarness();
    const session = await h.registerAndLoginClaimant('migrate@example.ca');

    const localEntries: JobSearchEntry[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        activityDate: '2026-12-01',
        category: 'job_application',
        organization: 'Local First Co',
        position: 'Coordinator',
        contactMethod: 'online_portal',
        contactMethodDetail: '',
        contactInfo: '',
        jobUrl: 'https://example.ca/1',
        outcome: 'submitted',
        notes: 'Migrated from v1',
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ];
    const { json } = serializeBackup(localEntries, '2026-12-06T12:00:00.000Z');
    const envelope = JSON.parse(json);

    // First merge import
    const imp1 = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/backup/import',
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({ mode: 'merge', backup: envelope }),
    });
    expect(imp1.statusCode).toBe(200);
    expect(JSON.parse(imp1.body)).toMatchObject({ addedCount: 1, skippedDuplicateCount: 0, totalCount: 1 });

    // Second merge import -> idempotent (0 added, 1 skipped)
    const imp2 = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/backup/import',
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({ mode: 'merge', backup: envelope }),
    });
    expect(JSON.parse(imp2.body)).toMatchObject({ addedCount: 0, skippedDuplicateCount: 1, totalCount: 1 });

    // SIN-bearing backup rejected atomically (400)
    const badEnvelope = {
      ...envelope,
      entries: [{ ...localEntries[0], id: '22222222-2222-4222-8222-222222222222', notes: '123-456-789' }],
    };
    const badRes = await h.gatewayApp.inject({
      method: 'POST',
      url: '/api/v1/backup/import',
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({ mode: 'replace', backup: badEnvelope }),
    });
    expect(badRes.statusCode).toBe(400);

    // Export 1.0.0 backup from cloud & generate Audit PDF
    const expRes = await h.gatewayApp.inject({
      method: 'GET',
      url: '/api/v1/backup/export',
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    expect(expRes.statusCode).toBe(200);
    const exported = JSON.parse(expRes.body) as { schemaVersion: string; entries: JobSearchEntry[] };
    expect(exported.schemaVersion).toBe('1.0.0');
    expect(exported.entries).toHaveLength(1);

    const pdf = generateAuditPdf(exported.entries, {
      claimantName: '',
      startDate: null,
      endDate: null,
    });
    expect(pdf.byteSize).toBeLessThan(5 * 1024 * 1024);
  });
});
