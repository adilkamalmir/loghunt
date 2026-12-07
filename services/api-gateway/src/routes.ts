import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  INBOUND_EMAIL_LIMITS,
  inboundEmailPayloadSchema,
  type AuditEventInput,
  type TokenVerifier,
} from '@loghunt/contracts';
import { sendProxyReply } from './app';
import { createGatewayAuthGuard } from './authMiddleware';
import { CircuitOpenError, ResilientServiceProxy } from './proxy';

const PER_ALIAS_WINDOW_MS = 60_000;
const PER_ALIAS_MAX_REQUESTS = 20;
const aliasRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkAliasRateLimit(alias: string): boolean {
  const now = Date.now();
  const entry = aliasRateBuckets.get(alias);
  if (!entry || entry.resetAt <= now) {
    if (aliasRateBuckets.size > 10_000) {
      aliasRateBuckets.clear();
    }
    aliasRateBuckets.set(alias, { count: 1, resetAt: now + PER_ALIAS_WINDOW_MS });
    return true;
  }
  if (entry.count >= PER_ALIAS_MAX_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function buildForwardHeaders(request: FastifyRequest): Record<string, string> {
  const headers: Record<string, string> = {
    'x-correlation-id': request.correlationId,
  };
  if (request.headers.authorization) {
    headers.authorization = request.headers.authorization;
  }
  if (request.headers.cookie) {
    headers.cookie = request.headers.cookie;
  }
  if (request.headers['content-type']) {
    headers['content-type'] = request.headers['content-type'];
  }
  return headers;
}

function serializeBody(body: unknown): string | undefined {
  if (body === undefined || body === null) return undefined;
  return typeof body === 'string' ? body : JSON.stringify(body);
}

export function registerGatewayRoutes(
  app: FastifyInstance,
  deps: {
    verifier: TokenVerifier;
    identityProxy: ResilientServiceProxy;
    recordsProxy: ResilientServiceProxy;
    auditProxy: ResilientServiceProxy;
    emitAudit?: (event: AuditEventInput) => Promise<void>;
    inboundSecret?: string;
  },
) {
  const { verifier, identityProxy, recordsProxy, auditProxy, emitAudit } = deps;
  const inboundSecret = deps.inboundSecret ?? process.env.INBOUND_EMAIL_WEBHOOK_SECRET ?? '';

  const auditDenied = async (req: FastifyRequest, reasonCode: string) => {
    if (!emitAudit) return;
    await emitAudit({
      eventType: 'rbac.access.denied',
      actorId: req.authUser?.sub ?? 'anonymous',
      actorRole: req.authUser
        ? req.authUser.roles.includes('admin')
          ? 'admin'
          : 'claimant'
        : 'anonymous',
      targetResource: req.url.split('?')[0].slice(0, 128),
      outcome: 'deny',
      reasonCode,
      sourceService: 'api-gateway',
      correlationId: req.correlationId,
    });
  };

  const forward = async (
    proxy: ResilientServiceProxy,
    targetPath: string,
    request: FastifyRequest,
    reply: FastifyReply,
  ) => {
    try {
      const res = await proxy.forward({
        method: request.method,
        path: targetPath,
        headers: buildForwardHeaders(request),
        body: serializeBody(request.body),
      });
      return sendProxyReply(reply, res);
    } catch (err) {
      const status = err instanceof CircuitOpenError ? 503 : 502;
      return reply.code(status).send({
        error: 'Downstream service temporarily unavailable.',
        code: 'service_unavailable',
        correlationId: request.correlationId,
      });
    }
  };

  // Public auth endpoints (tighter rate limit)
  const publicAuthRoutes = [
    'POST /api/v1/auth/register',
    'POST /api/v1/auth/verify-email',
    'POST /api/v1/auth/verify-email/resend',
    'POST /api/v1/auth/login',
    'POST /api/v1/auth/password-reset/request',
    'POST /api/v1/auth/password-reset/confirm',
    'GET /api/v1/auth/google/start',
    'GET /api/v1/auth/google/callback',
    'POST /api/v1/auth/google/exchange',
    'POST /api/v1/auth/refresh',
  ];

  for (const routeDef of publicAuthRoutes) {
    const [method, fullPath] = routeDef.split(' ');
    const downstreamPath = fullPath.replace('/api', '');
    app.route({
      method: method as 'GET' | 'POST',
      url: fullPath,
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      handler: async (request, reply) => {
        const queryIdx = request.url.indexOf('?');
        const suffix = queryIdx >= 0 ? request.url.slice(queryIdx) : '';
        return forward(identityProxy, `${downstreamPath}${suffix}`, request, reply);
      },
    });
  }

  // Authenticated self account & logout routes
  const selfGuard = createGatewayAuthGuard(verifier, 'account:self', auditDenied);
  app.post('/api/v1/auth/logout', { preHandler: selfGuard }, (req, reply) =>
    forward(identityProxy, '/v1/auth/logout', req, reply),
  );
  app.post('/api/v1/auth/logout-all', { preHandler: selfGuard }, (req, reply) =>
    forward(identityProxy, '/v1/auth/logout-all', req, reply),
  );
  app.post('/api/v1/auth/change-password', { preHandler: selfGuard }, (req, reply) =>
    forward(identityProxy, '/v1/auth/change-password', req, reply),
  );
  app.get('/api/v1/account', { preHandler: selfGuard }, (req, reply) =>
    forward(identityProxy, '/v1/account', req, reply),
  );
  app.delete('/api/v1/account', { preHandler: selfGuard }, (req, reply) =>
    forward(identityProxy, '/v1/account', req, reply),
  );

  // Claimant-only EI entries & backup routes (admin explicitly blocked by RBAC)
  const entriesGuard = createGatewayAuthGuard(verifier, 'entries:crud', auditDenied);
  const backupGuard = createGatewayAuthGuard(verifier, 'backup:crud', auditDenied);

  app.get('/api/v1/entries', { preHandler: entriesGuard }, (req, reply) => {
    const queryIdx = req.url.indexOf('?');
    const suffix = queryIdx >= 0 ? req.url.slice(queryIdx) : '';
    return forward(recordsProxy, `/v1/entries${suffix}`, req, reply);
  });
  app.post('/api/v1/entries', { preHandler: entriesGuard }, (req, reply) =>
    forward(recordsProxy, '/v1/entries', req, reply),
  );
  app.put('/api/v1/entries/:id', { preHandler: entriesGuard }, (req, reply) => {
    const { id } = req.params as { id: string };
    return forward(recordsProxy, `/v1/entries/${encodeURIComponent(id)}`, req, reply);
  });
  app.delete('/api/v1/entries/:id', { preHandler: entriesGuard }, (req, reply) => {
    const { id } = req.params as { id: string };
    return forward(recordsProxy, `/v1/entries/${encodeURIComponent(id)}`, req, reply);
  });

  app.get('/api/v1/backup/export', { preHandler: backupGuard }, (req, reply) =>
    forward(recordsProxy, '/v1/backup/export', req, reply),
  );
  app.post(
    '/api/v1/backup/import',
    { preHandler: backupGuard, bodyLimit: 5 * 1024 * 1024 + 64 * 1024 },
    (req, reply) => forward(recordsProxy, '/v1/backup/import', req, reply),
  );

  // Claimant forwarding alias & staged email draft routes
  app.get('/api/v1/auth/forwarding-alias', { preHandler: entriesGuard }, (req, reply) =>
    forward(identityProxy, '/v1/auth/forwarding-alias', req, reply),
  );
  app.post('/api/v1/auth/forwarding-alias', { preHandler: entriesGuard }, (req, reply) =>
    forward(identityProxy, '/v1/auth/forwarding-alias', req, reply),
  );
  app.delete('/api/v1/auth/forwarding-alias', { preHandler: entriesGuard }, (req, reply) =>
    forward(identityProxy, '/v1/auth/forwarding-alias', req, reply),
  );

  app.get('/api/v1/records/email-drafts', { preHandler: entriesGuard }, (req, reply) =>
    forward(recordsProxy, '/v1/email-drafts', req, reply),
  );
  app.post(
    '/api/v1/records/email-drafts/:draftId/confirm',
    { preHandler: entriesGuard },
    (req, reply) => {
      const { draftId } = req.params as { draftId: string };
      return forward(
        recordsProxy,
        `/v1/email-drafts/${encodeURIComponent(draftId)}/confirm`,
        req,
        reply,
      );
    },
  );
  app.delete('/api/v1/records/email-drafts/:draftId', { preHandler: entriesGuard }, (req, reply) => {
    const { draftId } = req.params as { draftId: string };
    return forward(recordsProxy, `/v1/email-drafts/${encodeURIComponent(draftId)}`, req, reply);
  });

  // Public authenticated inbound email webhook (1 MB cap, attachments stripped)
  app.post(
    '/api/v1/inbound/email',
    {
      bodyLimit: INBOUND_EMAIL_LIMITS.maxPayloadBytes,
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (req, reply) => {
      const provided = String(req.headers['x-loghunt-inbound-secret'] ?? '');
      const bufA = Buffer.from(provided);
      const bufB = Buffer.from(inboundSecret);
      if (!inboundSecret || bufA.length !== bufB.length || !timingSafeEqual(bufA, bufB)) {
        return reply.code(401).send({
          error: 'Unauthorized inbound webhook.',
          code: 'unauthorized',
          correlationId: req.correlationId,
        });
      }

      const rawBody =
        req.body && typeof req.body === 'object'
          ? { ...(req.body as Record<string, unknown>) }
          : {};
      delete rawBody.attachments;

      const parsed = inboundEmailPayloadSchema.safeParse(rawBody);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid inbound email payload.',
          code: 'validation_error',
          correlationId: req.correlationId,
        });
      }

      if (!checkAliasRateLimit(parsed.data.recipientAlias)) {
        return reply.code(429).send({
          error: 'Too many inbound emails for this forwarding alias.',
          code: 'rate_limited',
          correlationId: req.correlationId,
        });
      }

      if (!parsed.data.spfPass || !parsed.data.dkimPass) {
        return reply.code(202).send({ status: 'accepted' });
      }

      try {
        const verifyRes = await identityProxy.forward({
          method: 'POST',
          path: '/internal/v1/forwarding-alias/verify',
          headers: {
            'content-type': 'application/json',
            'x-correlation-id': req.correlationId,
            'x-loghunt-inbound-secret': inboundSecret,
          },
          body: JSON.stringify({
            aliasToken: parsed.data.recipientAlias,
            senderEmail: parsed.data.senderEmail,
          }),
        });

        if (verifyRes.status !== 200) {
          return reply.code(202).send({ status: 'accepted' });
        }
        const verifyJson = JSON.parse(verifyRes.body) as { verified?: boolean; userId?: string | null };
        if (!verifyJson.verified || !verifyJson.userId) {
          return reply.code(202).send({ status: 'accepted' });
        }

        const processRes = await recordsProxy.forward({
          method: 'POST',
          path: '/internal/v1/inbound-email',
          headers: {
            'content-type': 'application/json',
            'x-correlation-id': req.correlationId,
            'x-loghunt-inbound-secret': inboundSecret,
          },
          body: JSON.stringify({
            userId: verifyJson.userId,
            payload: parsed.data,
          }),
        });

        return sendProxyReply(reply, processRes);
      } catch (err) {
        const status = err instanceof CircuitOpenError ? 503 : 502;
        return reply.code(status).send({
          error: 'Downstream service temporarily unavailable.',
          code: 'service_unavailable',
          correlationId: req.correlationId,
        });
      }
    },
  );

  // Admin-only routes (privacy-restricted: users metadata & redacted audit log only)
  const adminUsersReadGuard = createGatewayAuthGuard(verifier, 'admin:users:read', auditDenied);
  const adminUsersRoleGuard = createGatewayAuthGuard(verifier, 'admin:users:roles', auditDenied);
  const adminAuditGuard = createGatewayAuthGuard(verifier, 'admin:audit:read', auditDenied);

  app.get('/api/v1/admin/users', { preHandler: adminUsersReadGuard }, (req, reply) => {
    const queryIdx = req.url.indexOf('?');
    const suffix = queryIdx >= 0 ? req.url.slice(queryIdx) : '';
    return forward(identityProxy, `/v1/admin/users${suffix}`, req, reply);
  });
  app.put('/api/v1/admin/users/:userId/roles', { preHandler: adminUsersRoleGuard }, (req, reply) => {
    const { userId } = req.params as { userId: string };
    return forward(identityProxy, `/v1/admin/users/${encodeURIComponent(userId)}/roles`, req, reply);
  });
  app.get('/api/v1/admin/audit-events', { preHandler: adminAuditGuard }, (req, reply) => {
    const queryIdx = req.url.indexOf('?');
    const suffix = queryIdx >= 0 ? req.url.slice(queryIdx) : '';
    return forward(auditProxy, `/v1/audit-events${suffix}`, req, reply);
  });
  app.get('/api/v1/admin/audit-events/verify', { preHandler: adminAuditGuard }, (req, reply) =>
    forward(auditProxy, '/v1/audit-events/verify', req, reply),
  );
}
