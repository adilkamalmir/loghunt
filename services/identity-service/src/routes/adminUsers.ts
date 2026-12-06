import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  hasPermission,
  roleUpdateRequestSchema,
  type AuditEventInput,
  type TokenVerifier,
  type UserJwtClaims,
} from '@loghunt/contracts';
import { LastAdminError, type IdentityRepo } from '../db';

const listQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

const userIdParamSchema = z.object({ userId: z.string().uuid() }).strict();

export function registerAdminUserRoutes(
  app: FastifyInstance,
  deps: {
    repo: IdentityRepo;
    verifier: TokenVerifier;
    emitAudit: (event: AuditEventInput) => Promise<void>;
  },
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
    if (!hasPermission(claims.roles, 'admin:users:read')) {
      await deps.emitAudit({
        eventType: 'rbac.access.denied',
        actorId: claims.sub,
        actorRole: 'claimant',
        targetResource: 'admin:users',
        outcome: 'deny',
        reasonCode: 'forbidden_role',
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
      return reply.code(403).send({
        error: 'Administrator role required.',
        code: 'forbidden',
        correlationId: request.correlationId,
      });
    }
    request.authUser = claims;
  };

  app.get('/v1/admin/users', { preHandler: adminGuard }, async (request, reply) => {
    const parsed = listQuerySchema.safeParse(request.query ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid pagination parameters.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }
    return deps.repo.listUsersRedacted(parsed.data.limit, parsed.data.offset);
  });

  app.put('/v1/admin/users/:userId/roles', { preHandler: adminGuard }, async (request, reply) => {
    const params = userIdParamSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({
        error: 'Invalid user ID.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }
    const parsed = roleUpdateRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid role assignment payload.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    try {
      const updated = await deps.repo.updateUserRoles(params.data.userId, parsed.data.roles);
      if (!updated) {
        return reply.code(404).send({
          error: 'User not found.',
          code: 'not_found',
          correlationId: request.correlationId,
        });
      }
      await deps.emitAudit({
        eventType: 'rbac.role.changed',
        actorId: request.authUser!.sub,
        actorRole: 'admin',
        targetResource: `user:${updated.id}`,
        outcome: 'allow',
        reasonCode: `roles:${updated.roles.join(',')}`,
        sourceService: 'identity-service',
        correlationId: request.correlationId,
      });
      return {
        id: updated.id,
        roles: updated.roles,
        status: updated.status,
        tokenVersion: updated.tokenVersion,
      };
    } catch (err) {
      if (err instanceof LastAdminError) {
        await deps.emitAudit({
          eventType: 'rbac.role.changed',
          actorId: request.authUser!.sub,
          actorRole: 'admin',
          targetResource: `user:${params.data.userId}`,
          outcome: 'deny',
          reasonCode: 'last_admin_protected',
          sourceService: 'identity-service',
          correlationId: request.correlationId,
        });
        return reply.code(409).send({
          error: err.message,
          code: 'last_admin_protected',
          correlationId: request.correlationId,
        });
      }
      throw err;
    }
  });
}
