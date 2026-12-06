import { beforeEach, describe, expect, it } from 'vitest';
import { IndexedDbEntryStore } from '../../src/storage/indexedDbStore';
import { MemoryEntryStore } from '../../src/storage/memoryStore';
import type { JobSearchEntry } from '../../src/domain/types';

function makeEntry(id: string, date: string): JobSearchEntry {
  return {
    id,
    activityDate: date,
    category: 'job_application',
    organization: 'Test Corp',
    position: 'Analyst',
    contactMethod: 'online_portal',
    contactMethodDetail: '',
    contactInfo: '',
    jobUrl: 'https://example.com',
    outcome: 'submitted',
    notes: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

describe.each([
  ['IndexedDbEntryStore', () => new IndexedDbEntryStore()],
  ['MemoryEntryStore', () => new MemoryEntryStore()],
])('%s', (_name, createStore) => {
  let store: IndexedDbEntryStore | MemoryEntryStore;

  beforeEach(async () => {
    store = createStore();
    await store.clearAll();
  });

  it('saves, lists, updates, and deletes entries while tracking changesSinceBackup', async () => {
    const e1 = makeEntry('11111111-1111-4111-8111-111111111111', '2026-12-01');
    await store.saveEntry(e1);
    expect(await store.listEntries()).toHaveLength(1);
    expect((await store.getWorkspaceMeta()).changesSinceBackup).toBe(1);

    await store.markBackupCompleted('2026-12-01T12:00:00.000Z');
    const meta = await store.getWorkspaceMeta();
    expect(meta.changesSinceBackup).toBe(0);
    expect(meta.lastBackupAt).toBe('2026-12-01T12:00:00.000Z');

    await store.deleteEntry(e1.id);
    expect(await store.listEntries()).toHaveLength(0);
    expect((await store.getWorkspaceMeta()).changesSinceBackup).toBe(1);
  });

  it('imports entries idempotently in merge mode and overwrites in replace mode', async () => {
    const e1 = makeEntry('11111111-1111-4111-8111-111111111111', '2026-12-01');
    const e2 = makeEntry('22222222-2222-4222-8222-222222222222', '2026-12-02');
    const e3 = makeEntry('33333333-3333-4333-8333-333333333333', '2026-12-03');

    await store.saveEntry(e1);
    const merge1 = await store.importEntries([e1, e2], 'merge');
    expect(merge1).toEqual({
      mode: 'merge',
      addedCount: 1,
      skippedDuplicateCount: 1,
      totalCount: 2,
    });

    const merge2 = await store.importEntries([e1, e2], 'merge');
    expect(merge2).toEqual({
      mode: 'merge',
      addedCount: 0,
      skippedDuplicateCount: 2,
      totalCount: 2,
    });

    const replace = await store.importEntries([e3], 'replace');
    expect(replace).toEqual({
      mode: 'replace',
      addedCount: 1,
      skippedDuplicateCount: 0,
      totalCount: 1,
    });
    expect((await store.listEntries()).map((e) => e.id)).toEqual([e3.id]);
  });
});
