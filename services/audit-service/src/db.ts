import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import {
  computeAuditEventHash,
  GENESIS_AUDIT_HASH,
  type AuditEventInput,
  type SecurityAuditEvent,
} from '@loghunt/contracts';

export interface AuditRepo {
  append(input: AuditEventInput): Promise<SecurityAuditEvent>;
  list(options: { limit: number; offset: number; eventType?: string }): Promise<{
    events: SecurityAuditEvent[];
    total: number;
  }>;
  listAllOrdered(): Promise<SecurityAuditEvent[]>;
}

export class InMemoryAuditRepo implements AuditRepo {
  private events: SecurityAuditEvent[] = [];

  async append(input: AuditEventInput): Promise<SecurityAuditEvent> {
    const prev = this.events[this.events.length - 1];
    const seq = (prev?.seq ?? 0) + 1;
    const prevHash = prev?.eventHash ?? GENESIS_AUDIT_HASH;
    const base: Omit<SecurityAuditEvent, 'eventHash'> = {
      ...input,
      seq,
      id: randomUUID(),
      occurredAt: new Date().toISOString(),
      prevHash,
    };
    const event: SecurityAuditEvent = {
      ...base,
      eventHash: computeAuditEventHash(base),
    };
    this.events.push(event);
    return { ...event };
  }

  async list(options: { limit: number; offset: number; eventType?: string }) {
    const filtered = this.events
      .filter((e) => !options.eventType || e.eventType === options.eventType)
      .slice()
      .reverse();
    return {
      events: filtered.slice(options.offset, options.offset + options.limit),
      total: filtered.length,
    };
  }

  async listAllOrdered() {
    return this.events.map((e) => ({ ...e }));
  }

  // Test-only helper for tamper-detection tests
  _tamperEventForTest(index: number, patch: Partial<SecurityAuditEvent>) {
    if (this.events[index]) {
      this.events[index] = { ...this.events[index], ...patch };
    }
  }
}

export class PgAuditRepo implements AuditRepo {
  constructor(private readonly pool: Pool) {}

  private mapRow(row: Record<string, unknown>): SecurityAuditEvent {
    return {
      seq: Number(row.seq),
      id: String(row.id),
      eventType: row.event_type as SecurityAuditEvent['eventType'],
      actorId: String(row.actor_id),
      actorRole: row.actor_role as SecurityAuditEvent['actorRole'],
      targetResource: String(row.target_resource),
      outcome: row.outcome as SecurityAuditEvent['outcome'],
      reasonCode: String(row.reason_code),
      sourceService: row.source_service as SecurityAuditEvent['sourceService'],
      correlationId: String(row.correlation_id),
      occurredAt: new Date(String(row.occurred_at)).toISOString(),
      prevHash: String(row.prev_hash),
      eventHash: String(row.event_hash),
    };
  }

  async append(input: AuditEventInput): Promise<SecurityAuditEvent> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
      const prevRes = await client.query(
        'SELECT seq, event_hash FROM security_audit_events ORDER BY seq DESC LIMIT 1',
      );
      const prevSeq = prevRes.rows[0] ? Number(prevRes.rows[0].seq) : 0;
      const prevHash = prevRes.rows[0] ? String(prevRes.rows[0].event_hash) : GENESIS_AUDIT_HASH;
      const seq = prevSeq + 1;
      const id = randomUUID();
      const occurredAt = new Date().toISOString();

      const base: Omit<SecurityAuditEvent, 'eventHash'> = {
        ...input,
        seq,
        id,
        occurredAt,
        prevHash,
      };
      const eventHash = computeAuditEventHash(base);

      await client.query(
        `INSERT INTO security_audit_events (
          seq, id, event_type, actor_id, actor_role, target_resource, outcome,
          reason_code, source_service, correlation_id, occurred_at, prev_hash, event_hash
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          seq,
          id,
          input.eventType,
          input.actorId,
          input.actorRole,
          input.targetResource,
          input.outcome,
          input.reasonCode,
          input.sourceService,
          input.correlationId,
          occurredAt,
          prevHash,
          eventHash,
        ],
      );
      await client.query('COMMIT');
      return { ...base, eventHash };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async list(options: { limit: number; offset: number; eventType?: string }) {
    const params: unknown[] = [];
    let where = '';
    if (options.eventType) {
      params.push(options.eventType);
      where = `WHERE event_type = $1`;
    }
    const countRes = await this.pool.query(
      `SELECT COUNT(*)::INT AS total FROM security_audit_events ${where}`,
      params,
    );
    const listParams = [...params, options.limit, options.offset];
    const rowsRes = await this.pool.query(
      `SELECT * FROM security_audit_events ${where} ORDER BY seq DESC LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams,
    );
    return {
      events: rowsRes.rows.map((r) => this.mapRow(r)),
      total: Number(countRes.rows[0].total),
    };
  }

  async listAllOrdered() {
    const res = await this.pool.query('SELECT * FROM security_audit_events ORDER BY seq ASC');
    return res.rows.map((r) => this.mapRow(r));
  }
}
