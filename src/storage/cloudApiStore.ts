import type { JobSearchEntry, WorkspaceMeta } from '../domain/types';
import { ApiClientError, AuthClient, apiUrl } from './authClient';
import type { EntryStore, ImportResult } from './entryStore';

async function readApiError(res: Response): Promise<ApiClientError> {
  try {
    const data = (await res.json()) as { error?: string; code?: string };
    return new ApiClientError(
      data.error ?? `Request failed (${res.status})`,
      res.status,
      data.code ?? 'api_error',
    );
  } catch {
    return new ApiClientError(`Request failed (${res.status})`, res.status, 'api_error');
  }
}

function toStrictEntryPayload(entry: JobSearchEntry) {
  return {
    activityDate: entry.activityDate,
    category: entry.category,
    organization: entry.organization,
    position: entry.position,
    contactMethod: entry.contactMethod,
    contactMethodDetail: entry.contactMethodDetail,
    contactInfo: entry.contactInfo,
    jobUrl: entry.jobUrl,
    outcome: entry.outcome,
    notes: entry.notes,
  };
}

/**
 * Cloud-persisted EntryStore backed by the authenticated LogHunt API Gateway.
 * Keeps zero sensitive entry payloads in browser Web Storage.
 */
export class CloudApiEntryStore implements EntryStore {
  readonly mode = 'cloud-api' as const;
  private readonly knownIds = new Set<string>();
  private lastBackupAt: string | null = null;
  private changesSinceBackup = 0;
  private readonly auth: AuthClient;

  constructor(auth: AuthClient) {
    this.auth = auth;
  }

  async listEntries(): Promise<JobSearchEntry[]> {
    const all: JobSearchEntry[] = [];
    let offset = 0;
    const limit = 100;

    while (true) {
      const res = await this.auth.authorizedFetch(apiUrl(`/api/v1/entries?limit=${limit}&offset=${offset}`));
      if (!res.ok) {
        throw await readApiError(res);
      }
      const data = (await res.json()) as {
        entries: JobSearchEntry[];
        total: number;
        limit: number;
        offset: number;
      };
      all.push(...data.entries);
      if (all.length >= data.total || data.entries.length === 0) {
        break;
      }
      offset += data.entries.length;
    }

    this.knownIds.clear();
    for (const item of all) {
      this.knownIds.add(item.id);
    }
    return all;
  }

  async saveEntry(entry: JobSearchEntry): Promise<void> {
    const payload = toStrictEntryPayload(entry);
    if (this.knownIds.has(entry.id)) {
      const res = await this.auth.authorizedFetch(apiUrl(`/api/v1/entries/${encodeURIComponent(entry.id)}`), {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw await readApiError(res);
      }
      this.changesSinceBackup += 1;
      return;
    }

    const res = await this.auth.authorizedFetch(apiUrl('/api/v1/entries'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw await readApiError(res);
    }
    const created = (await res.json()) as JobSearchEntry;
    this.knownIds.add(created.id);
    this.changesSinceBackup += 1;
  }

  async deleteEntry(id: string): Promise<void> {
    const res = await this.auth.authorizedFetch(apiUrl(`/api/v1/entries/${encodeURIComponent(id)}`), {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== 404) {
      throw await readApiError(res);
    }
    this.knownIds.delete(id);
    this.changesSinceBackup += 1;
  }

  async importEntries(
    entries: JobSearchEntry[],
    mode: 'merge' | 'replace',
  ): Promise<ImportResult> {
    const res = await this.auth.authorizedFetch(apiUrl('/api/v1/backup/import'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mode,
        backup: {
          app: 'loghunt',
          schemaVersion: '1.0.0',
          exportedAt: new Date().toISOString(),
          entries,
        },
      }),
    });
    if (!res.ok) {
      throw await readApiError(res);
    }
    const result = (await res.json()) as ImportResult;
    this.changesSinceBackup += result.addedCount;
    return result;
  }

  async clearAll(): Promise<void> {
    await this.importEntries([], 'replace');
    this.knownIds.clear();
  }

  async getWorkspaceMeta(): Promise<WorkspaceMeta> {
    return {
      key: 'singleton',
      schemaVersion: '1.0.0',
      lastBackupAt: this.lastBackupAt,
      changesSinceBackup: this.changesSinceBackup,
    };
  }

  async markBackupCompleted(exportedAtIso: string): Promise<WorkspaceMeta> {
    this.lastBackupAt = exportedAtIso;
    this.changesSinceBackup = 0;
    return this.getWorkspaceMeta();
  }
}
