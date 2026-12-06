import { SCHEMA_VERSION } from '../domain/constants';
import type { JobSearchEntry, WorkspaceMeta } from '../domain/types';
import type { EntryStore, ImportResult } from './entryStore';

export class MemoryEntryStore implements EntryStore {
  readonly mode = 'memory-fallback' as const;
  private entries = new Map<string, JobSearchEntry>();
  private meta: WorkspaceMeta = {
    key: 'singleton',
    lastBackupAt: null,
    changesSinceBackup: 0,
    schemaVersion: SCHEMA_VERSION,
  };

  async listEntries(): Promise<JobSearchEntry[]> {
    return Array.from(this.entries.values());
  }

  async saveEntry(entry: JobSearchEntry): Promise<void> {
    this.entries.set(entry.id, entry);
    this.meta = {
      ...this.meta,
      changesSinceBackup: this.meta.changesSinceBackup + 1,
    };
  }

  async deleteEntry(id: string): Promise<void> {
    if (this.entries.delete(id)) {
      this.meta = {
        ...this.meta,
        changesSinceBackup: this.meta.changesSinceBackup + 1,
      };
    }
  }

  async importEntries(
    entries: JobSearchEntry[],
    mode: 'merge' | 'replace',
  ): Promise<ImportResult> {
    let addedCount = 0;
    let skippedDuplicateCount = 0;

    if (mode === 'replace') {
      this.entries.clear();
      for (const entry of entries) {
        this.entries.set(entry.id, entry);
      }
      addedCount = entries.length;
    } else {
      for (const entry of entries) {
        if (this.entries.has(entry.id)) {
          skippedDuplicateCount += 1;
        } else {
          this.entries.set(entry.id, entry);
          addedCount += 1;
        }
      }
    }

    if (mode === 'replace' || addedCount > 0) {
      this.meta = {
        ...this.meta,
        changesSinceBackup: this.meta.changesSinceBackup + 1,
      };
    }

    return {
      mode,
      addedCount,
      skippedDuplicateCount,
      totalCount: this.entries.size,
    };
  }

  async clearAll(): Promise<void> {
    this.entries.clear();
    this.meta = {
      key: 'singleton',
      lastBackupAt: null,
      changesSinceBackup: 0,
      schemaVersion: SCHEMA_VERSION,
    };
  }

  async getWorkspaceMeta(): Promise<WorkspaceMeta> {
    return { ...this.meta };
  }

  async markBackupCompleted(exportedAtIso: string): Promise<WorkspaceMeta> {
    this.meta = {
      key: 'singleton',
      lastBackupAt: exportedAtIso,
      changesSinceBackup: 0,
      schemaVersion: SCHEMA_VERSION,
    };
    return { ...this.meta };
  }
}
