import type { FastifyInstance } from 'fastify';
import {
  APP_IDENTIFIER,
  cloudBackupImportRequestSchema,
  SCHEMA_VERSION,
  type AuditEventInput,
  type PortableBackupEnvelope,
  type TokenVerifier,
} from '@loghunt/contracts';
import type { RecordsRepo, StoredCloudEntryRow } from '../db';
import type { FieldCipher } from '../fieldCrypto';
import { createRecordsClaimantGuard, decryptRow } from './entries';

export function registerBackupRoutes(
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

  app.get('/v1/backup/export', { preHandler: guard }, async (request) => {
    const ownerId = request.authUser!.sub;
    const rows = await repo.listAllByOwner(ownerId);
    const envelope: PortableBackupEnvelope = {
      app: APP_IDENTIFIER,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      entries: rows.map((r) => decryptRow(r, cipher)),
    };
    return envelope;
  });

  app.post('/v1/backup/import', { preHandler: guard }, async (request, reply) => {
    const parsed = cloudBackupImportRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Invalid portable backup payload.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const ownerId = request.authUser!.sub;
    const rowsToImport: StoredCloudEntryRow[] = parsed.data.backup.entries.map((entry) => {
      const { ciphertext, keyVersion } = cipher.encrypt({
        organization: entry.organization,
        position: entry.position,
        contactMethodDetail: entry.contactMethodDetail,
        contactInfo: entry.contactInfo,
        jobUrl: entry.jobUrl,
        notes: entry.notes,
      });
      return {
        ownerId,
        id: entry.id,
        activityDate: entry.activityDate,
        category: entry.category,
        contactMethod: entry.contactMethod,
        outcome: entry.outcome,
        encryptedPayload: ciphertext,
        encryptionKeyVersion: keyVersion,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
      };
    });

    const result = await repo.importForOwner(ownerId, rowsToImport, parsed.data.mode);
    await emitAudit({
      eventType: 'records.backup.imported',
      actorId: ownerId,
      actorRole: 'claimant',
      targetResource: `backup:${parsed.data.mode}`,
      outcome: 'allow',
      reasonCode: `added_${result.addedCount}`,
      sourceService: 'records-service',
      correlationId: request.correlationId,
    });

    return {
      mode: parsed.data.mode,
      ...result,
    };
  });
}
