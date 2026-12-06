import type { FastifyInstance } from 'fastify';
import { auditEventInputSchema, type TokenVerifier } from '@loghunt/contracts';
import type { AuditRepo } from '../db';

export function registerInternalAuditRoutes(
  app: FastifyInstance,
  deps: { repo: AuditRepo; verifier: TokenVerifier },
) {
  app.post('/internal/v1/audit-events', async (request, reply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({
        error: 'Service authentication required.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    try {
      await deps.verifier.verifyServiceToken(
        authHeader.slice('Bearer '.length).trim(),
        'audit-service',
        'audit:write',
      );
    } catch {
      return reply.code(403).send({
        error: 'Invalid service credentials.',
        code: 'forbidden',
        correlationId: request.correlationId,
      });
    }

    const parsed = auditEventInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? 'Invalid audit event payload.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const created = await deps.repo.append(parsed.data);
    return reply.code(201).send(created);
  });
}
