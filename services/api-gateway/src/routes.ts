import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AuditEventInput, TokenVerifier } from '@loghunt/contracts';
import { sendProxyReply } from './app';
import { createGatewayAuthGuard } from './authMiddleware';
import { CircuitOpenError, ResilientServiceProxy } from './proxy';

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
  },
) {
  const { verifier, identityProxy, recordsProxy, auditProxy, emitAudit } = deps;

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
