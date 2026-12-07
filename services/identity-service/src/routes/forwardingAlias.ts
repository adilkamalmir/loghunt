import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  authEmailSchema,
  hasPermission,
  type AuditEventInput,
  type TokenVerifier,
  type UserJwtClaims,
} from '@loghunt/contracts';
import type { IdentityRepo } from '../db';

const verifyAliasSchema = z
  .object({
    aliasToken: z.string().trim().min(1).max(128),
    senderEmail: authEmailSchema,
  })
  .strict();

function formatForwardingAddress(aliasToken: string, domain: string): string {
  return `loghunt+${aliasToken}@${domain}`;
}

function safeSecretEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function registerForwardingAliasRoutes(
  app: FastifyInstance,
  deps: {
    repo: IdentityRepo;
    verifier: TokenVerifier;
    emitAudit: (event: AuditEventInput) => Promise<void>;
    inboundEmailDomain?: string;
    inboundSecret?: string;
  },
) {
  const { repo, verifier, emitAudit } = deps;
  const inboundDomain = deps.inboundEmailDomain ?? process.env.INBOUND_EMAIL_DOMAIN ?? 'inbound.loghunt.local';
  const inboundSecret = deps.inboundSecret ?? process.env.INBOUND_EMAIL_WEBHOOK_SECRET ?? '';

  const claimantGuard = async (request: FastifyRequest, reply: FastifyReply) => {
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

    const user = await repo.findUserById(claims.sub);
    if (!user || user.status !== 'active' || user.tokenVersion > claims.ver) {
      return reply.code(401).send({
        error: 'Session has been revoked.',
        code: 'session_revoked',
        correlationId: request.correlationId,
      });
    }

    if (!hasPermission(claims.roles, 'entries:crud')) {
      return reply.code(403).send({
        error: 'Forbidden.',
        code: 'forbidden',
        correlationId: request.correlationId,
      });
    }

    request.authUser = claims;
  };

  app.get('/v1/auth/forwarding-alias', { preHandler: claimantGuard }, async (request) => {
    const active = await repo.getActiveForwardingAlias(request.authUser!.sub);
    if (!active) {
      return { enabled: false, forwardingAddress: null, createdAt: null };
    }
    return {
      enabled: true,
      forwardingAddress: formatForwardingAddress(active.aliasToken, inboundDomain),
      createdAt: active.createdAt,
    };
  });

  app.post('/v1/auth/forwarding-alias', { preHandler: claimantGuard }, async (request) => {
    const userId = request.authUser!.sub;
    const aliasToken = randomBytes(18).toString('base64url');
    const created = await repo.rotateOrEnableForwardingAlias(userId, aliasToken);
    await emitAudit({
      eventType: 'forwarding_alias.updated',
      actorId: userId,
      actorRole: 'claimant',
      targetResource: `user:${userId}`,
      outcome: 'allow',
      reasonCode: 'alias_enabled_or_rotated',
      sourceService: 'identity-service',
      correlationId: request.correlationId,
    });
    return {
      enabled: true,
      forwardingAddress: formatForwardingAddress(created.aliasToken, inboundDomain),
      createdAt: created.createdAt,
    };
  });

  app.delete('/v1/auth/forwarding-alias', { preHandler: claimantGuard }, async (request, reply) => {
    const userId = request.authUser!.sub;
    await repo.revokeForwardingAlias(userId);
    await emitAudit({
      eventType: 'forwarding_alias.revoked',
      actorId: userId,
      actorRole: 'claimant',
      targetResource: `user:${userId}`,
      outcome: 'allow',
      reasonCode: 'alias_revoked',
      sourceService: 'identity-service',
      correlationId: request.correlationId,
    });
    return reply.code(204).send();
  });

  app.post('/internal/v1/forwarding-alias/verify', async (request, reply) => {
    const providedSecret = String(request.headers['x-loghunt-inbound-secret'] ?? '');
    if (!inboundSecret || !safeSecretEqual(providedSecret, inboundSecret)) {
      return reply.code(403).send({
        error: 'Forbidden.',
        code: 'forbidden',
        correlationId: request.correlationId,
      });
    }

    const parsed = verifyAliasSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid verification payload.',
        code: 'validation_error',
        correlationId: request.correlationId,
      });
    }

    const match = await repo.verifyForwardingAliasSender(
      parsed.data.aliasToken,
      parsed.data.senderEmail,
    );
    return { verified: Boolean(match), userId: match?.userId ?? null };
  });
}
