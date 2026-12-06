import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AUDIT_EVENT_TYPES, hasPermission, type TokenVerifier, type UserJwtClaims } from '@loghunt/contracts';
import type { AuditRepo } from '../db';
import { verifyAuditHashChain } from '../hashChain';

const querySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
    eventType: z.enum(AUDIT_EVENT_TYPES).optional(),
  })
  .strict();

export function registerAdminAuditRoutes(
  app: FastifyInstance,
  deps: { repo: AuditRepo; verifier: TokenVerifier },
) {
  const adminGuard = async (request: FastifyRequest, reply: FastifyReply) => {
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
      claims = await deps.verifier.verifyUserToken(authHeader.slice('Bearer '.length).trim());
    } catch {
      return reply.code(401).send({
        error: 'Invalid or expired session.',
        code: 'unauthorized',
        correlationId: request.correlationId,
      });
    }

    if (!hasPermission(claims.roles, 'admin:audit:read')) {
      return reply.code(403).send({
        error: 'Administrator role required.',
        code: 'forbidden',
        correlationId: request.correlationId,
      });
    }

    request.authUser = claims;
  };

  app.get('/v1/audit-events', { preHandler: adminGuard }, async (request, reply) => {
    const parsed = querySchema.safeParse(request.query ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid audit query parameters.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }
    return deps.repo.list(parsed.data);
  });

  app.get('/v1/audit-events/verify', { preHandler: adminGuard }, async () => {
    const all = await deps.repo.listAllOrdered();
    return verifyAuditHashChain(all);
  });
}
