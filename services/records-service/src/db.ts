import { Pool } from 'pg';
import type { ActivityCategory, ActivityOutcome, ContactMethod } from '@loghunt/contracts';

export interface StoredCloudEntryRow {
  ownerId: string;
  id: string;
  activityDate: string;
  category: ActivityCategory;
  contactMethod: ContactMethod;
  outcome: ActivityOutcome;
  encryptedPayload: string;
  encryptionKeyVersion: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredStagedEmailDraftRow {
  userId: string;
  id: string;
  activityDate: string;
  contactMethod: ContactMethod;
  outcome: ActivityOutcome;
  encryptedPayload: string;
  encryptionKeyVersion: string;
  duplicateWarning: boolean;
  sinRedactedWarning: boolean;
  missingFields: Array<'organization' | 'position' | 'activityDate'>;
  createdAt: string;
  expiresAt: string;
}

export interface RecordsRepo {
  listByOwner(
    ownerId: string,
    options: { limit: number; offset: number; startDate?: string; endDate?: string },
  ): Promise<{ rows: StoredCloudEntryRow[]; total: number }>;
  listAllByOwner(ownerId: string): Promise<StoredCloudEntryRow[]>;
  getByOwnerAndId(ownerId: string, id: string): Promise<StoredCloudEntryRow | null>;
  upsert(row: StoredCloudEntryRow): Promise<void>;
  deleteByOwnerAndId(ownerId: string, id: string): Promise<boolean>;
  importForOwner(
    ownerId: string,
    rows: StoredCloudEntryRow[],
    mode: 'merge' | 'replace',
  ): Promise<{ addedCount: number; skippedDuplicateCount: number; totalCount: number }>;
  purgeOwner(ownerId: string): Promise<number>;
  createStagedDraft(row: StoredStagedEmailDraftRow, maxPending: number): Promise<void>;
  listStagedDrafts(userId: string): Promise<StoredStagedEmailDraftRow[]>;
  getStagedDraft(userId: string, id: string): Promise<StoredStagedEmailDraftRow | null>;
  confirmStagedDraft(
    userId: string,
    draftId: string,
    entryRow: StoredCloudEntryRow,
  ): Promise<boolean>;
  deleteStagedDraft(userId: string, id: string): Promise<boolean>;
}

export class InMemoryRecordsRepo implements RecordsRepo {
  private rows = new Map<string, StoredCloudEntryRow>();
  private drafts = new Map<string, StoredStagedEmailDraftRow>();

  private key(ownerId: string, id: string) {
    return `${ownerId}:${id}`;
  }

  async listByOwner(
    ownerId: string,
    options: { limit: number; offset: number; startDate?: string; endDate?: string },
  ) {
    const filtered = Array.from(this.rows.values())
      .filter((r) => {
        if (r.ownerId !== ownerId) return false;
        if (options.startDate && r.activityDate < options.startDate) return false;
        if (options.endDate && r.activityDate > options.endDate) return false;
        return true;
      })
      .sort((a, b) => b.activityDate.localeCompare(a.activityDate));

    return {
      rows: filtered.slice(options.offset, options.offset + options.limit),
      total: filtered.length,
    };
  }

  async listAllByOwner(ownerId: string) {
    return Array.from(this.rows.values())
      .filter((r) => r.ownerId === ownerId)
      .sort((a, b) => a.activityDate.localeCompare(b.activityDate));
  }

  async getByOwnerAndId(ownerId: string, id: string) {
    return this.rows.get(this.key(ownerId, id)) ?? null;
  }

  async upsert(row: StoredCloudEntryRow) {
    this.rows.set(this.key(row.ownerId, row.id), { ...row });
  }

  async deleteByOwnerAndId(ownerId: string, id: string) {
    return this.rows.delete(this.key(ownerId, id));
  }

  async importForOwner(ownerId: string, incoming: StoredCloudEntryRow[], mode: 'merge' | 'replace') {
    let addedCount = 0;
    let skippedDuplicateCount = 0;

    if (mode === 'replace') {
      await this.purgeOwner(ownerId);
      for (const r of incoming) {
        this.rows.set(this.key(ownerId, r.id), { ...r, ownerId });
      }
      addedCount = incoming.length;
    } else {
      for (const r of incoming) {
        const k = this.key(ownerId, r.id);
        if (this.rows.has(k)) {
          skippedDuplicateCount += 1;
        } else {
          this.rows.set(k, { ...r, ownerId });
          addedCount += 1;
        }
      }
    }

    const totalCount = (await this.listAllByOwner(ownerId)).length;
    return { addedCount, skippedDuplicateCount, totalCount };
  }

  async purgeOwner(ownerId: string) {
    let deleted = 0;
    for (const [k, r] of this.rows.entries()) {
      if (r.ownerId === ownerId) {
        this.rows.delete(k);
        deleted += 1;
      }
    }
    for (const [k, d] of this.drafts.entries()) {
      if (d.userId === ownerId) {
        this.drafts.delete(k);
      }
    }
    return deleted;
  }

  private purgeExpiredInMemory(userId: string) {
    const nowIso = new Date().toISOString();
    for (const [k, d] of this.drafts.entries()) {
      if (d.userId === userId && d.expiresAt <= nowIso) {
        this.drafts.delete(k);
      }
    }
  }

  async createStagedDraft(row: StoredStagedEmailDraftRow, maxPending: number) {
    this.purgeExpiredInMemory(row.userId);
    const existing = Array.from(this.drafts.values())
      .filter((d) => d.userId === row.userId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    while (existing.length >= maxPending) {
      const oldest = existing.shift();
      if (oldest) {
        this.drafts.delete(this.key(row.userId, oldest.id));
      }
    }
    this.drafts.set(this.key(row.userId, row.id), { ...row, missingFields: [...row.missingFields] });
  }

  async listStagedDrafts(userId: string) {
    this.purgeExpiredInMemory(userId);
    return Array.from(this.drafts.values())
      .filter((d) => d.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((d) => ({ ...d, missingFields: [...d.missingFields] }));
  }

  async getStagedDraft(userId: string, id: string) {
    this.purgeExpiredInMemory(userId);
    const d = this.drafts.get(this.key(userId, id));
    return d ? { ...d, missingFields: [...d.missingFields] } : null;
  }

  async confirmStagedDraft(userId: string, draftId: string, entryRow: StoredCloudEntryRow) {
    this.purgeExpiredInMemory(userId);
    const k = this.key(userId, draftId);
    if (!this.drafts.has(k)) return false;
    this.drafts.delete(k);
    this.rows.set(this.key(userId, entryRow.id), { ...entryRow });
    return true;
  }

  async deleteStagedDraft(userId: string, id: string) {
    return this.drafts.delete(this.key(userId, id));
  }
}

export class PgRecordsRepo implements RecordsRepo {
  constructor(private readonly pool: Pool) {}

  private mapRow(row: Record<string, unknown>): StoredCloudEntryRow {
    return {
      ownerId: String(row.owner_id),
      id: String(row.id),
      activityDate: String(row.activity_date),
      category: row.category as ActivityCategory,
      contactMethod: row.contact_method as ContactMethod,
      outcome: row.outcome as ActivityOutcome,
      encryptedPayload: String(row.encrypted_payload),
      encryptionKeyVersion: String(row.encryption_key_version),
      createdAt: new Date(String(row.created_at)).toISOString(),
      updatedAt: new Date(String(row.updated_at)).toISOString(),
    };
  }

  async listByOwner(
    ownerId: string,
    options: { limit: number; offset: number; startDate?: string; endDate?: string },
  ) {
    const conditions = ['owner_id = $1'];
    const params: unknown[] = [ownerId];
    if (options.startDate) {
      params.push(options.startDate);
      conditions.push(`activity_date >= $${params.length}`);
    }
    if (options.endDate) {
      params.push(options.endDate);
      conditions.push(`activity_date <= $${params.length}`);
    }
    const whereClause = conditions.join(' AND ');

    const countRes = await this.pool.query(
      `SELECT COUNT(*)::INT AS total FROM job_search_entries WHERE ${whereClause}`,
      params,
    );
    const listParams = [...params, options.limit, options.offset];
    const listRes = await this.pool.query(
      `SELECT * FROM job_search_entries WHERE ${whereClause}
       ORDER BY activity_date DESC, created_at DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams,
    );
    return {
      rows: listRes.rows.map((r) => this.mapRow(r)),
      total: Number(countRes.rows[0].total),
    };
  }

  async listAllByOwner(ownerId: string) {
    const res = await this.pool.query(
      'SELECT * FROM job_search_entries WHERE owner_id = $1 ORDER BY activity_date ASC, created_at ASC',
      [ownerId],
    );
    return res.rows.map((r) => this.mapRow(r));
  }

  async getByOwnerAndId(ownerId: string, id: string) {
    const res = await this.pool.query(
      'SELECT * FROM job_search_entries WHERE owner_id = $1 AND id = $2',
      [ownerId, id],
    );
    return res.rows[0] ? this.mapRow(res.rows[0]) : null;
  }

  async upsert(row: StoredCloudEntryRow) {
    await this.pool.query(
      `INSERT INTO job_search_entries (
        owner_id, id, activity_date, category, contact_method, outcome,
        encrypted_payload, encryption_key_version, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      ON CONFLICT (owner_id, id) DO UPDATE SET
        activity_date = EXCLUDED.activity_date,
        category = EXCLUDED.category,
        contact_method = EXCLUDED.contact_method,
        outcome = EXCLUDED.outcome,
        encrypted_payload = EXCLUDED.encrypted_payload,
        encryption_key_version = EXCLUDED.encryption_key_version,
        updated_at = EXCLUDED.updated_at`,
      [
        row.ownerId,
        row.id,
        row.activityDate,
        row.category,
        row.contactMethod,
        row.outcome,
        row.encryptedPayload,
        row.encryptionKeyVersion,
        row.createdAt,
        row.updatedAt,
      ],
    );
  }

  async deleteByOwnerAndId(ownerId: string, id: string) {
    const res = await this.pool.query(
      'DELETE FROM job_search_entries WHERE owner_id = $1 AND id = $2',
      [ownerId, id],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async importForOwner(ownerId: string, incoming: StoredCloudEntryRow[], mode: 'merge' | 'replace') {
    const client = await this.pool.connect();
    let addedCount = 0;
    let skippedDuplicateCount = 0;

    try {
      await client.query('BEGIN');
      if (mode === 'replace') {
        await client.query('DELETE FROM job_search_entries WHERE owner_id = $1', [ownerId]);
      }

      for (const r of incoming) {
        const res = await client.query(
          `INSERT INTO job_search_entries (
            owner_id, id, activity_date, category, contact_method, outcome,
            encrypted_payload, encryption_key_version, created_at, updated_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
          ON CONFLICT (owner_id, id) DO NOTHING`,
          [
            ownerId,
            r.id,
            r.activityDate,
            r.category,
            r.contactMethod,
            r.outcome,
            r.encryptedPayload,
            r.encryptionKeyVersion,
            r.createdAt,
            r.updatedAt,
          ],
        );
        if ((res.rowCount ?? 0) > 0) {
          addedCount += 1;
        } else {
          skippedDuplicateCount += 1;
        }
      }

      const countRes = await client.query(
        'SELECT COUNT(*)::INT AS total FROM job_search_entries WHERE owner_id = $1',
        [ownerId],
      );
      await client.query('COMMIT');
      return {
        addedCount,
        skippedDuplicateCount,
        totalCount: Number(countRes.rows[0].total),
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async purgeOwner(ownerId: string) {
    await this.pool.query('DELETE FROM staged_email_drafts WHERE user_id = $1', [ownerId]);
    const res = await this.pool.query('DELETE FROM job_search_entries WHERE owner_id = $1', [
      ownerId,
    ]);
    return res.rowCount ?? 0;
  }

  private mapDraftRow(row: Record<string, unknown>): StoredStagedEmailDraftRow {
    return {
      userId: String(row.user_id),
      id: String(row.id),
      activityDate:
        row.activity_date instanceof Date
          ? row.activity_date.toISOString().slice(0, 10)
          : String(row.activity_date).slice(0, 10),
      contactMethod: row.contact_method as ContactMethod,
      outcome: row.outcome as ActivityOutcome,
      encryptedPayload: String(row.encrypted_payload),
      encryptionKeyVersion: String(row.encryption_key_version),
      duplicateWarning: Boolean(row.duplicate_warning),
      sinRedactedWarning: Boolean(row.sin_redacted_warning),
      missingFields: (row.missing_fields as Array<'organization' | 'position' | 'activityDate'>) ?? [],
      createdAt: new Date(String(row.created_at)).toISOString(),
      expiresAt: new Date(String(row.expires_at)).toISOString(),
    };
  }

  async createStagedDraft(row: StoredStagedEmailDraftRow, maxPending: number) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'DELETE FROM staged_email_drafts WHERE user_id = $1 AND expires_at <= NOW()',
        [row.userId],
      );
      await client.query(
        `DELETE FROM staged_email_drafts
         WHERE id IN (
           SELECT id FROM staged_email_drafts
           WHERE user_id = $1
           ORDER BY created_at DESC
           OFFSET $2
         )`,
        [row.userId, Math.max(0, maxPending - 1)],
      );
      await client.query(
        `INSERT INTO staged_email_drafts (
          id, user_id, activity_date, contact_method, outcome,
          encrypted_payload, encryption_key_version, duplicate_warning,
          sin_redacted_warning, missing_fields, created_at, expires_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          row.id,
          row.userId,
          row.activityDate,
          row.contactMethod,
          row.outcome,
          row.encryptedPayload,
          row.encryptionKeyVersion,
          row.duplicateWarning,
          row.sinRedactedWarning,
          row.missingFields,
          row.createdAt,
          row.expiresAt,
        ],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listStagedDrafts(userId: string) {
    await this.pool.query(
      'DELETE FROM staged_email_drafts WHERE user_id = $1 AND expires_at <= NOW()',
      [userId],
    );
    const res = await this.pool.query(
      `SELECT * FROM staged_email_drafts
       WHERE user_id = $1 AND expires_at > NOW()
       ORDER BY created_at DESC`,
      [userId],
    );
    return res.rows.map((r) => this.mapDraftRow(r));
  }

  async getStagedDraft(userId: string, id: string) {
    const res = await this.pool.query(
      `SELECT * FROM staged_email_drafts
       WHERE user_id = $1 AND id = $2 AND expires_at > NOW()`,
      [userId, id],
    );
    return res.rows[0] ? this.mapDraftRow(res.rows[0]) : null;
  }

  async confirmStagedDraft(userId: string, draftId: string, entryRow: StoredCloudEntryRow) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const delRes = await client.query(
        `DELETE FROM staged_email_drafts
         WHERE user_id = $1 AND id = $2 AND expires_at > NOW()`,
        [userId, draftId],
      );
      if ((delRes.rowCount ?? 0) === 0) {
        await client.query('ROLLBACK');
        return false;
      }
      await client.query(
        `INSERT INTO job_search_entries (
          owner_id, id, activity_date, category, contact_method, outcome,
          encrypted_payload, encryption_key_version, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          entryRow.ownerId,
          entryRow.id,
          entryRow.activityDate,
          entryRow.category,
          entryRow.contactMethod,
          entryRow.outcome,
          entryRow.encryptedPayload,
          entryRow.encryptionKeyVersion,
          entryRow.createdAt,
          entryRow.updatedAt,
        ],
      );
      await client.query('COMMIT');
      return true;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async deleteStagedDraft(userId: string, id: string) {
    const res = await this.pool.query(
      'DELETE FROM staged_email_drafts WHERE user_id = $1 AND id = $2',
      [userId, id],
    );
    return (res.rowCount ?? 0) > 0;
  }
}
