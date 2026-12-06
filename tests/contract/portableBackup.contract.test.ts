import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createBackupEnvelope,
  parseAndValidateBackup,
  serializeBackup,
} from '../../src/export/portableBackup';
import type { JobSearchEntry } from '../../src/domain/types';

function makeEntry(id: string): JobSearchEntry {
  return {
    id,
    activityDate: '2026-12-01',
    category: 'job_application',
    organization: 'Maple Tech',
    position: 'Developer',
    contactMethod: 'online_portal',
    contactMethodDetail: '',
    contactInfo: 'jobs@maple.ca',
    jobUrl: 'https://maple.ca/jobs/1',
    outcome: 'submitted',
    notes: 'Clean entry',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

describe('portableBackup contract', () => {
  it('matches portable-backup.schema.json required structure and round-trips cleanly', () => {
    const schemaText = readFileSync(
      resolve(process.cwd(), 'specs/001-ei-job-search-log/contracts/portable-backup.schema.json'),
      'utf8',
    );
    const schema = JSON.parse(schemaText) as {
      required: string[];
      properties: { app: { const: string }; schemaVersion: { const: string } };
    };

    const entry = makeEntry('11111111-1111-4111-8111-111111111111');
    const envelope = createBackupEnvelope([entry], '2026-12-06T07:00:00.000Z');
    for (const reqKey of schema.required) {
      expect(envelope).toHaveProperty(reqKey);
    }
    expect(envelope.app).toBe(schema.properties.app.const);
    expect(envelope.schemaVersion).toBe(schema.properties.schemaVersion.const);

    const { json } = serializeBackup([entry], '2026-12-06T07:00:00.000Z');
    const parsed = parseAndValidateBackup(json, Buffer.byteLength(json, 'utf8'), []);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.envelope.entries).toHaveLength(1);
      expect(parsed.newCount).toBe(1);
    }
  });

  it('rejects malformed JSON, unsupported schemaVersion, >5 MB payloads, duplicate IDs, and SIN-containing entries', () => {
    const malformed = parseAndValidateBackup('{bad json', 10, []);
    expect(malformed.ok).toBe(false);

    const oversized = parseAndValidateBackup('{}', 5 * 1024 * 1024 + 1, []);
    expect(oversized.ok).toBe(false);

    const wrongVersion = parseAndValidateBackup(
      JSON.stringify({
        app: 'loghunt',
        schemaVersion: '2.0.0',
        exportedAt: '2026-12-06T07:00:00.000Z',
        entries: [],
      }),
      100,
      [],
    );
    expect(wrongVersion.ok).toBe(false);

    const entry = makeEntry('11111111-1111-4111-8111-111111111111');
    const dupIds = parseAndValidateBackup(
      JSON.stringify({
        app: 'loghunt',
        schemaVersion: '1.0.0',
        exportedAt: '2026-12-06T07:00:00.000Z',
        entries: [entry, entry],
      }),
      500,
      [],
    );
    expect(dupIds.ok).toBe(false);

    const sinEntry = { ...entry, notes: '123-456-789' };
    const withSin = parseAndValidateBackup(
      JSON.stringify({
        app: 'loghunt',
        schemaVersion: '1.0.0',
        exportedAt: '2026-12-06T07:00:00.000Z',
        entries: [sinEntry],
      }),
      500,
      [],
    );
    expect(withSin.ok).toBe(false);
  });
});
