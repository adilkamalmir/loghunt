import {
  computeAuditEventHash,
  GENESIS_AUDIT_HASH,
  type SecurityAuditEvent,
} from '@loghunt/contracts';

export interface ChainVerificationResult {
  valid: boolean;
  checkedCount: number;
  brokenAtSeq: number | null;
}

export function verifyAuditHashChain(events: SecurityAuditEvent[]): ChainVerificationResult {
  let expectedPrevHash = GENESIS_AUDIT_HASH;

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (ev.seq !== i + 1 || ev.prevHash !== expectedPrevHash) {
      return { valid: false, checkedCount: i + 1, brokenAtSeq: ev.seq };
    }
    const recomputed = computeAuditEventHash({
      seq: ev.seq,
      id: ev.id,
      eventType: ev.eventType,
      actorId: ev.actorId,
      actorRole: ev.actorRole,
      targetResource: ev.targetResource,
      outcome: ev.outcome,
      reasonCode: ev.reasonCode,
      sourceService: ev.sourceService,
      correlationId: ev.correlationId,
      occurredAt: ev.occurredAt,
      prevHash: ev.prevHash,
    });
    if (recomputed !== ev.eventHash) {
      return { valid: false, checkedCount: i + 1, brokenAtSeq: ev.seq };
    }
    expectedPrevHash = ev.eventHash;
  }

  return { valid: true, checkedCount: events.length, brokenAtSeq: null };
}
