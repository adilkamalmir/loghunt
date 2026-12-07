import { createHash } from 'node:crypto';
import { z } from 'zod';
import { containsSinPattern } from './domain';

export const AUDIT_EVENT_TYPES = [
  'auth.login.succeeded',
  'auth.login.failed',
  'auth.magic_link.requested',
  'auth.magic_link.consumed',
  'auth.oauth.failed',
  'session.revoked',
  'session.revoked_all',
  'rbac.access.denied',
  'rbac.role.changed',
  'account.registered',
  'account.verification_resent',
  'account.consent.granted',
  'account.status.changed',
  'account.password_changed',
  'account.deleted',
  'records.backup.imported',
  'records.purged',
  'forwarding_alias.updated',
  'forwarding_alias.revoked',
  'records.email_draft.processed',
] as const;

export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[number];

export const ACTOR_ROLES = ['anonymous', 'claimant', 'admin', 'service'] as const;
export const SOURCE_SERVICES = [
  'api-gateway',
  'identity-service',
  'records-service',
  'audit-service',
] as const;

const EMAIL_LIKE_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const UUID_RESOURCE_RE =
  /^(?:(?:user|session|entry):)?[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function noPiiText(maxLength: number) {
  return z
    .string()
    .min(1)
    .max(maxLength)
    .refine((v) => !EMAIL_LIKE_RE.test(v), {
      message: 'Audit event fields must never contain email addresses.',
    })
    .refine((v) => UUID_RESOURCE_RE.test(v) || !containsSinPattern(v), {
      message: 'Audit event fields must never contain SIN-like numbers.',
    });
}

export const auditEventInputSchema = z
  .object({
    eventType: z.enum(AUDIT_EVENT_TYPES),
    actorId: noPiiText(64),
    actorRole: z.enum(ACTOR_ROLES),
    targetResource: noPiiText(128),
    outcome: z.enum(['allow', 'deny']),
    reasonCode: noPiiText(64),
    sourceService: z.enum(SOURCE_SERVICES),
    correlationId: z.string().uuid(),
  })
  .strict();

export type AuditEventInput = z.infer<typeof auditEventInputSchema>;

export interface SecurityAuditEvent extends AuditEventInput {
  seq: number;
  id: string;
  occurredAt: string;
  prevHash: string;
  eventHash: string;
}

export const GENESIS_AUDIT_HASH = '0'.repeat(64);

export function computeAuditEventHash(
  event: Omit<SecurityAuditEvent, 'eventHash'>,
): string {
  const canonical = [
    String(event.seq),
    event.id,
    event.eventType,
    event.actorId,
    event.actorRole,
    event.targetResource,
    event.outcome,
    event.reasonCode,
    event.sourceService,
    event.correlationId,
    event.occurredAt,
    event.prevHash,
  ].join('|');
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}
