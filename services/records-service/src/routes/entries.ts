import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  entriesQuerySchema,
  entryPayloadSchema,
  hasPermission,
  type AuditEventInput,
  type JobSearchEntry,
  type TokenVerifier,
  type UserJwtClaims,
} from '@loghunt/contracts';
import type { RecordsRepo, StoredCloudEntryRow } from '../db';
import type { FieldCipher } from '../fieldCrypto';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: UserJwtClaims;
    correlationId: string;
  }
}

const idParamSchema = z.object({ id: z.string().uuid() }).strict();

export function createRecordsClaimantGuard(
  verifier: TokenVerifier,
  emitAudit: (event: AuditEventInput) => Promise<void>,
) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({
        error: 'Authentication required.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    let claims: UserJwtClaims;
    try {
      claims = await verifier.verifyUserToken(authHeader.slice('Bearer '.length).trim());
    } catch {
      return reply.code(401).send({
        error: 'Invalid or expired session.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    if (!hasPermission(claims.roles, 'entries:crud')) {
      await emitAudit({
        eventType: 'rbac.access.denied',
        actorId: claims.sub,
        actorRole: claims.roles.includes('admin') ? 'admin' : 'claimant',
        targetResource: 'records:entries',
        outcome: 'deny',
        reasonCode: 'forbidden_role',
        sourceService: 'records-service',
        correlationId: request.correlationId,
      });
      return reply.code(403).send({
        error: 'Access to claimant job search records is restricted to claimant accounts.',
        code: 'forbidden',
        correlationId: request.correlationId,
      });
    }

    request.authUser = claims;
  };
}

export function decryptRow(row: StoredCloudEntryRow, cipher: FieldCipher): JobSearchEntry {
  const sensitive = cipher.decrypt(row.encryptedPayload, row.encryptionKeyVersion);
  return {
    id: row.id,
    activityDate: row.activityDate,
    category: row.category,
    organization: sensitive.organization,
    position: sensitive.position,
    contactMethod: row.contactMethod,
    contactMethodDetail: sensitive.contactMethodDetail,
    contactInfo: sensitive.contactInfo,
    jobUrl: sensitive.jobUrl,
    outcome: row.outcome,
    notes: sensitive.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function registerEntryRoutes(
  app: FastifyInstance,
  deps: {
    repo: RecordsRepo;
    cipher: FieldCipher;
    verifier: TokenVerifier;
    emitAudit: (event: AuditEventInput) => Promise<void>;
  },
) {
  const { repo, cipher, verifier, emitAudit } = deps;
  const guard = createRecordsClaimantGuard(verifier, emitAudit);

  app.get('/v1/entries', { preHandler: guard }, async (request, reply) => {
    const parsedQuery = entriesQuerySchema.safeParse(request.query ?? {});
    if (!parsedQuery.success) {
      return reply.code(400).send({
        error: parsedQuery.error.issues[0]?.message ?? 'Invalid query parameters.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const ownerId = request.authUser!.sub;
    const { rows, total } = await repo.listByOwner(ownerId, parsedQuery.data);
    return {
      entries: rows.map((r) => decryptRow(r, cipher)),
      total,
      limit: parsedQuery.data.limit,
      offset: parsedQuery.data.offset,
    };
  });

  app.post('/v1/entries', { preHandler: guard }, async (request, reply) => {
    const parsed = entryPayloadSchema.safeParse(request.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid job search entry.';
      if (msg.includes('Social Insurance Number')) {
        await emitAudit({
          eventType: 'rbac.access.denied',
          actorId: request.authUser!.sub,
          actorRole: 'claimant',
          targetResource: 'records:entries',
          outcome: 'deny',
          reasonCode: 'sin_rejected',
          sourceService: 'records-service',
          correlationId: request.correlationId,
        });
      }
      return reply.code(400).send({
        error: msg,
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const ownerId = request.authUser!.sub;
    const nowIso = new Date().toISOString();
    const id = randomUUID();
    const { ciphertext, keyVersion } = cipher.encrypt({
      organization: parsed.data.organization,
      position: parsed.data.position,
      contactMethodDetail: parsed.data.contactMethodDetail,
      contactInfo: parsed.data.contactInfo,
      jobUrl: parsed.data.jobUrl,
      notes: parsed.data.notes,
    });

    const row: StoredCloudEntryRow = {
      ownerId,
      id,
      activityDate: parsed.data.activityDate,
      category: parsed.data.category,
      contactMethod: parsed.data.contactMethod,
      outcome: parsed.data.outcome,
      encryptedPayload: ciphertext,
      encryptionKeyVersion: keyVersion,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await repo.upsert(row);

    return reply.code(201).send(decryptRow(row, cipher));
  });

  app.put('/v1/entries/:id', { preHandler: guard }, async (request, reply) => {
    const params = idParamSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({
        error: 'Invalid entry ID.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const parsed = entryPayloadSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Invalid job search entry.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const ownerId = request.authUser!.sub;
    const existing = await repo.getByOwnerAndId(ownerId, params.data.id);
    if (!existing) {
      await emitAudit({
        eventType: 'rbac.access.denied',
        actorId: ownerId,
        actorRole: 'claimant',
        targetResource: `entry:${params.data.id}`,
        outcome: 'deny',
        reasonCode: 'ownership_mismatch',
        sourceService: 'records-service',
        correlationId: request.correlationId,
      });
      return reply.code(404).send({
        error: 'Entry not found.',
        code: 'not_found',
        correlationId: request.correlationId,
      });
    }

    const { ciphertext, keyVersion } = cipher.encrypt({
      organization: parsed.data.organization,
      position: parsed.data.position,
      contactMethodDetail: parsed.data.contactMethodDetail,
      contactInfo: parsed.data.contactInfo,
      jobUrl: parsed.data.jobUrl,
      notes: parsed.data.notes,
    });

    const updated: StoredCloudEntryRow = {
      ...existing,
      activityDate: parsed.data.activityDate,
      category: parsed.data.category,
      contactMethod: parsed.data.contactMethod,
      outcome: parsed.data.outcome,
      encryptedPayload: ciphertext,
      encryptionKeyVersion: keyVersion,
      updatedAt: new Date().toISOString(),
    };
    await repo.upsert(updated);
    return decryptRow(updated, cipher);
  });

  app.delete('/v1/entries/:id', { preHandler: guard }, async (request, reply) => {
    const params = idParamSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({
        error: 'Invalid entry ID.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const ownerId = request.authUser!.sub;
    const deleted = await repo.deleteByOwnerAndId(ownerId, params.data.id);
    if (!deleted) {
      await emitAudit({
        eventType: 'rbac.access.denied',
        actorId: ownerId,
        actorRole: 'claimant',
        targetResource: `entry:${params.data.id}`,
        outcome: 'deny',
        reasonCode: 'ownership_mismatch',
        sourceService: 'records-service',
        correlationId: request.correlationId,
      });
      return reply.code(404).send({
        error: 'Entry not found.',
        code: 'not_found',
        correlationId: request.correlationId,
      });
    }
    return reply.code(204).send();
  });
}
