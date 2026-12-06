import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AuditEventInput, TokenVerifier } from '@loghunt/contracts';
import type { RecordsRepo } from '../db';

const userIdParamSchema = z.object({ userId: z.string().uuid() }).strict();

export function registerInternalPurgeRoute(
  app: FastifyInstance,
  deps: {
    repo: RecordsRepo;
    verifier: TokenVerifier;
    emitAudit: (event: AuditEventInput) => Promise<void>;
  },
) {
  app.delete('/internal/v1/users/:userId/records', async (request, reply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({
        error: 'Service authentication required.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    try {
      const svc = await deps.verifier.verifyServiceToken(
        authHeader.slice('Bearer '.length).trim(),
        'records-service',
        'records:purge',
      );
      if (svc.sub !== 'identity-service') {
        throw new Error('Unexpected caller service');
      }
    } catch {
      return reply.code(403).send({
        error: 'Invalid service credentials.',
        code: 'forbidden',
        correlationId: request.correlationId,
      });
    }

    const params = userIdParamSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({
        error: 'Invalid user ID.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const deletedCount = await deps.repo.purgeOwner(params.data.userId);
    await deps.emitAudit({
      eventType: 'records.purged',
      actorId: 'identity-service',
      actorRole: 'service',
      targetResource: `user:${params.data.userId}`,
      outcome: 'allow',
      reasonCode: `purged_${deletedCount}`,
      sourceService: 'records-service',
      correlationId: request.correlationId,
    });

    return { deletedCount };
  });
}
