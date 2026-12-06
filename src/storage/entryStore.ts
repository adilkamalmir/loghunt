import type { JobSearchEntry, WorkspaceMeta } from '../domain/types';
import { IndexedDbEntryStore } from './indexedDbStore';
import { MemoryEntryStore } from './memoryStore';

export type StorageMode = 'indexeddb' | 'memory-fallback' | 'cloud-api';

export interface ImportResult {
  mode: 'merge' | 'replace';
  addedCount: number;
  skippedDuplicateCount: number;
  totalCount: number;
}

export interface EntryStore {
  readonly mode: StorageMode;
  listEntries(): Promise<JobSearchEntry[]>;
  saveEntry(entry: JobSearchEntry): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  importEntries(entries: JobSearchEntry[], mode: 'merge' | 'replace'): Promise<ImportResult>;
  clearAll(): Promise<void>;
  getWorkspaceMeta(): Promise<WorkspaceMeta>;
  markBackupCompleted(exportedAtIso: string): Promise<WorkspaceMeta>;
}

export async function createEntryStore(): Promise<EntryStore> {
  if (typeof indexedDB === 'undefined') {
    return new MemoryEntryStore();
  }
  try {
    const store = new IndexedDbEntryStore();
    await store.probe();
    return store;
  } catch {
    return new MemoryEntryStore();
  }
}
