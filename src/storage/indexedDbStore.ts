import { SCHEMA_VERSION } from '../domain/constants';
import type { JobSearchEntry, WorkspaceMeta } from '../domain/types';
import type { EntryStore, ImportResult } from './entryStore';

const DB_NAME = 'loghunt_db';
const DB_VERSION = 1;
const ENTRIES_STORE = 'entries';
const META_STORE = 'workspace_meta';
const META_KEY = 'singleton' as const;

function defaultMeta(): WorkspaceMeta {
  return {
    key: META_KEY,
    lastBackupAt: null,
    changesSinceBackup: 0,
    schemaVersion: SCHEMA_VERSION,
  };
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export class IndexedDbEntryStore implements EntryStore {
  readonly mode = 'indexeddb' as const;
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) {
      return this.dbPromise;
    }
    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(ENTRIES_STORE)) {
          const entryStore = db.createObjectStore(ENTRIES_STORE, { keyPath: 'id' });
          entryStore.createIndex('by_date', 'activityDate', { unique: false });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        this.dbPromise = null;
        reject(req.error ?? new Error('Failed to open IndexedDB'));
      };
    });
    return this.dbPromise;
  }

  async probe(): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction([META_STORE], 'readonly');
    await requestToPromise(tx.objectStore(META_STORE).get(META_KEY));
    await transactionDone(tx);
  }

  async listEntries(): Promise<JobSearchEntry[]> {
    const db = await this.openDb();
    const tx = db.transaction([ENTRIES_STORE], 'readonly');
    const items = await requestToPromise<JobSearchEntry[]>(tx.objectStore(ENTRIES_STORE).getAll());
    await transactionDone(tx);
    return items;
  }

  async saveEntry(entry: JobSearchEntry): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction([ENTRIES_STORE, META_STORE], 'readwrite');
    const entriesStore = tx.objectStore(ENTRIES_STORE);
    const metaStore = tx.objectStore(META_STORE);

    await requestToPromise(entriesStore.put(entry));
    const currentMeta = (await requestToPromise<WorkspaceMeta | undefined>(
      metaStore.get(META_KEY),
    )) ?? defaultMeta();
    await requestToPromise(
      metaStore.put({
        ...currentMeta,
        changesSinceBackup: currentMeta.changesSinceBackup + 1,
      }),
    );
    await transactionDone(tx);
  }

  async deleteEntry(id: string): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction([ENTRIES_STORE, META_STORE], 'readwrite');
    const entriesStore = tx.objectStore(ENTRIES_STORE);
    const metaStore = tx.objectStore(META_STORE);

    const existing = await requestToPromise<JobSearchEntry | undefined>(entriesStore.get(id));
    if (existing) {
      await requestToPromise(entriesStore.delete(id));
      const currentMeta = (await requestToPromise<WorkspaceMeta | undefined>(
        metaStore.get(META_KEY),
      )) ?? defaultMeta();
      await requestToPromise(
        metaStore.put({
          ...currentMeta,
          changesSinceBackup: currentMeta.changesSinceBackup + 1,
        }),
      );
    }
    await transactionDone(tx);
  }

  async importEntries(
    entries: JobSearchEntry[],
    mode: 'merge' | 'replace',
  ): Promise<ImportResult> {
    const db = await this.openDb();
    const tx = db.transaction([ENTRIES_STORE, META_STORE], 'readwrite');
    const entriesStore = tx.objectStore(ENTRIES_STORE);
    const metaStore = tx.objectStore(META_STORE);

    let addedCount = 0;
    let skippedDuplicateCount = 0;

    if (mode === 'replace') {
      await requestToPromise(entriesStore.clear());
      for (const entry of entries) {
        await requestToPromise(entriesStore.put(entry));
      }
      addedCount = entries.length;
    } else {
      const existing = await requestToPromise<JobSearchEntry[]>(entriesStore.getAll());
      const existingIds = new Set(existing.map((e) => e.id));
      for (const entry of entries) {
        if (existingIds.has(entry.id)) {
          skippedDuplicateCount += 1;
        } else {
          await requestToPromise(entriesStore.put(entry));
          existingIds.add(entry.id);
          addedCount += 1;
        }
      }
    }

    const allAfter = await requestToPromise<JobSearchEntry[]>(entriesStore.getAll());
    const currentMeta = (await requestToPromise<WorkspaceMeta | undefined>(
      metaStore.get(META_KEY),
    )) ?? defaultMeta();
    await requestToPromise(
      metaStore.put({
        ...currentMeta,
        changesSinceBackup:
          mode === 'replace' || addedCount > 0
            ? currentMeta.changesSinceBackup + 1
            : currentMeta.changesSinceBackup,
      }),
    );

    await transactionDone(tx);
    return {
      mode,
      addedCount,
      skippedDuplicateCount,
      totalCount: allAfter.length,
    };
  }

  async clearAll(): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction([ENTRIES_STORE, META_STORE], 'readwrite');
    await requestToPromise(tx.objectStore(ENTRIES_STORE).clear());
    await requestToPromise(tx.objectStore(META_STORE).put(defaultMeta()));
    await transactionDone(tx);
  }

  async getWorkspaceMeta(): Promise<WorkspaceMeta> {
    const db = await this.openDb();
    const tx = db.transaction([META_STORE], 'readonly');
    const meta = await requestToPromise<WorkspaceMeta | undefined>(
      tx.objectStore(META_STORE).get(META_KEY),
    );
    await transactionDone(tx);
    return meta ?? defaultMeta();
  }

  async markBackupCompleted(exportedAtIso: string): Promise<WorkspaceMeta> {
    const db = await this.openDb();
    const tx = db.transaction([META_STORE], 'readwrite');
    const updated: WorkspaceMeta = {
      key: META_KEY,
      lastBackupAt: exportedAtIso,
      changesSinceBackup: 0,
      schemaVersion: SCHEMA_VERSION,
    };
    await requestToPromise(tx.objectStore(META_STORE).put(updated));
    await transactionDone(tx);
    return updated;
  }
}
