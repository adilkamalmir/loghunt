import { randomUUID, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  confirmDraftRequestSchema,
  INBOUND_EMAIL_LIMITS,
  inboundEmailPayloadSchema,
  type AuditEventInput,
  type StagedEmailDraft,
  type TokenVerifier,
} from '@loghunt/contracts';
import type { RecordsRepo, StoredCloudEntryRow, StoredStagedEmailDraftRow } from '../db';
import { extractEmailConfirmation } from '../emailExtractor';
import type { EncryptedSensitiveFields, FieldCipher } from '../fieldCrypto';
import { createRecordsClaimantGuard } from './entries';

const draftIdParamSchema = z.object({ draftId: z.string().uuid() }).strict();

const internalInboundSchema = z
  .object({
    userId: z.string().uuid(),
    payload: inboundEmailPayloadSchema,
  })
  .strict();

function safeSecretEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function normalizeMatchText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function registerEmailDraftRoutes(
  app: FastifyInstance,
  deps: {
    repo: RecordsRepo;
    cipher: FieldCipher;
    verifier: TokenVerifier;
    emitAudit: (event: AuditEventInput) => Promise<void>;
    inboundSecret?: string;
  },
) {
  const { repo, cipher, verifier, emitAudit } = deps;
  const inboundSecret = deps.inboundSecret ?? process.env.INBOUND_EMAIL_WEBHOOK_SECRET ?? '';
  const claimantGuard = createRecordsClaimantGuard(verifier, emitAudit);

  const decryptDraft = (row: StoredStagedEmailDraftRow): StagedEmailDraft => {
    const sensitive = cipher.decrypt(row.encryptedPayload, row.encryptionKeyVersion);
    return {
      id: row.id,
      activityDate: row.activityDate,
      organization: sensitive.organization,
      position: sensitive.position,
      contactMethod: row.contactMethod,
      outcome: row.outcome,
      jobUrl: sensitive.jobUrl,
      contactInfo: sensitive.contactInfo,
      notes: sensitive.notes,
      duplicateWarning: row.duplicateWarning,
      sinRedactedWarning: row.sinRedactedWarning,
      missingFields: row.missingFields,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
    };
  };

  app.post('/internal/v1/inbound-email', async (request, reply) => {
    const providedSecret = String(request.headers['x-loghunt-inbound-secret'] ?? '');
    if (!inboundSecret || !safeSecretEqual(providedSecret, inboundSecret)) {
      return reply.code(403).send({
        error: 'Forbidden.',
        code: 'forbidden',
        correlationId: request.correlationId,
      });
    }

    const parsed = internalInboundSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid inbound email payload.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const { userId, payload } = parsed.data;
    const extracted = extractEmailConfirmation(payload);

    // Check for potential duplicate on same activityDate + normalized organization & position
    let duplicateWarning = false;
    if (extracted.organization && extracted.position) {
      const sameDay = await repo.listByOwner(userId, {
        limit: 100,
        offset: 0,
        startDate: extracted.activityDate,
        endDate: extracted.activityDate,
      });
      const targetOrg = normalizeMatchText(extracted.organization);
      const targetPos = normalizeMatchText(extracted.position);
      for (const row of sameDay.rows) {
        const decrypted = cipher.decrypt(row.encryptedPayload, row.encryptionKeyVersion);
        if (
          normalizeMatchText(decrypted.organization) === targetOrg &&
          normalizeMatchText(decrypted.position) === targetPos
        ) {
          duplicateWarning = true;
          break;
        }
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const sensitive: EncryptedSensitiveFields = {
      organization: extracted.organization,
      position: extracted.position,
      contactMethodDetail: '',
      contactInfo: extracted.contactInfo,
      jobUrl: extracted.jobUrl,
      notes: extracted.notes,
    };
    const { ciphertext, keyVersion } = cipher.encrypt(sensitive);

    if (
      extracted.missingFields.length === 0 &&
      !extracted.sinRedactedWarning &&
      !duplicateWarning
    ) {
      const entryId = randomUUID();
      const entryRow: StoredCloudEntryRow = {
        ownerId: userId,
        id: entryId,
        activityDate: extracted.activityDate,
        category: 'job_application',
        contactMethod: extracted.contactMethod,
        outcome: extracted.outcome,
        encryptedPayload: ciphertext,
        encryptionKeyVersion: keyVersion,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await repo.upsert(entryRow);
      await emitAudit({
        eventType: 'records.email_draft.processed',
        actorId: userId,
        actorRole: 'claimant',
        targetResource: `entry:${entryId}`,
        outcome: 'allow',
        reasonCode: 'auto_logged',
        sourceService: 'records-service',
        correlationId: request.correlationId,
      });
      return reply.code(201).send({ status: 'auto_logged', entryId });
    }

    const draftId = randomUUID();
    const expiresAt = new Date(
      now.getTime() + INBOUND_EMAIL_LIMITS.draftTtlDays * 24 * 60 * 60 * 1000,
    ).toISOString();

    const draftRow: StoredStagedEmailDraftRow = {
      userId,
      id: draftId,
      activityDate: extracted.activityDate,
      contactMethod: extracted.contactMethod,
      outcome: extracted.outcome,
      encryptedPayload: ciphertext,
      encryptionKeyVersion: keyVersion,
      duplicateWarning,
      sinRedactedWarning: extracted.sinRedactedWarning,
      missingFields: extracted.missingFields,
      createdAt: nowIso,
      expiresAt,
    };
    await repo.createStagedDraft(draftRow, INBOUND_EMAIL_LIMITS.maxPendingDrafts);
    await emitAudit({
      eventType: 'records.email_draft.processed',
      actorId: userId,
      actorRole: 'claimant',
      targetResource: `user:${userId}`,
      outcome: 'allow',
      reasonCode: 'staged_draft',
      sourceService: 'records-service',
      correlationId: request.correlationId,
    });
    return reply.code(202).send({ status: 'staged', draftId });
  });

  app.get('/v1/email-drafts', { preHandler: claimantGuard }, async (request) => {
    const rows = await repo.listStagedDrafts(request.authUser!.sub);
    return { drafts: rows.map(decryptDraft) };
  });

  app.post('/v1/email-drafts/:draftId/confirm', { preHandler: claimantGuard }, async (request, reply) => {
    const params = draftIdParamSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({
        error: 'Invalid draft ID.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const parsed = confirmDraftRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Invalid entry payload.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const userId = request.authUser!.sub;
    const nowIso = new Date().toISOString();
    const entryId = randomUUID();
    const sensitive: EncryptedSensitiveFields = {
      organization: parsed.data.organization,
      position: parsed.data.position,
      contactMethodDetail: parsed.data.contactMethodDetail,
      contactInfo: parsed.data.contactInfo,
      jobUrl: parsed.data.jobUrl,
      notes: parsed.data.notes,
    };
    const { ciphertext, keyVersion } = cipher.encrypt(sensitive);
    const entryRow: StoredCloudEntryRow = {
      ownerId: userId,
      id: entryId,
      activityDate: parsed.data.activityDate,
      category: parsed.data.category,
      contactMethod: parsed.data.contactMethod,
      outcome: parsed.data.outcome,
      encryptedPayload: ciphertext,
      encryptionKeyVersion: keyVersion,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const confirmed = await repo.confirmStagedDraft(userId, params.data.draftId, entryRow);
    if (!confirmed) {
      return reply.code(404).send({
        error: 'Staged draft not found or expired.',
        code: 'not_found',
        correlationId: request.correlationId,
      });
    }

    await emitAudit({
      eventType: 'records.email_draft.processed',
      actorId: userId,
      actorRole: 'claimant',
      targetResource: `entry:${entryId}`,
      outcome: 'allow',
      reasonCode: 'draft_confirmed',
      sourceService: 'records-service',
      correlationId: request.correlationId,
    });

    return reply.code(201).send({
      entry: {
        id: entryId,
        ...parsed.data,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    });
  });

  app.delete('/v1/email-drafts/:draftId', { preHandler: claimantGuard }, async (request, reply) => {
    const params = draftIdParamSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({
        error: 'Invalid draft ID.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }
    const deleted = await repo.deleteStagedDraft(request.authUser!.sub, params.data.draftId);
    if (!deleted) {
      return reply.code(404).send({
        error: 'Staged draft not found.',
        code: 'not_found',
        correlationId: request.correlationId,
      });
    }
    return reply.code(204).send();
  });
}
