import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import {
  createRedactingLogger,
  getOrCreateCorrelationId,
  type TokenVerifier,
  type UserJwtClaims,
} from '@loghunt/contracts';
import type { AuditRepo } from './db';
import { registerAdminAuditRoutes } from './routes/adminAudit';
import { registerInternalAuditRoutes } from './routes/internalEvents';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: UserJwtClaims;
    correlationId: string;
  }
}

export function buildAuditApp(deps: {
  repo: AuditRepo;
  verifier: TokenVerifier;
}): FastifyInstance {
  const logger = createRedactingLogger('audit-service');
  const app = Fastify({
    loggerInstance: logger as unknown as FastifyBaseLogger,
  });

  app.addHook('onRequest', async (request, reply) => {
    const cid = getOrCreateCorrelationId(request.headers['x-correlation-id']);
    request.correlationId = cid;
    reply.header('X-Correlation-Id', cid);
  });

  app.setErrorHandler((err, request, reply) => {
    const errName = err instanceof Error ? err.name : 'Error';
    request.log.error({ err: { name: errName }, correlationId: request.correlationId }, 'Audit error');
    return reply.code(500).send({
      error: 'An unexpected error occurred.',
      code: 'internal_error',
      correlationId: request.correlationId,
    });
  });

  app.get('/health', async () => ({ status: 'ok', service: 'audit-service' }));

  registerInternalAuditRoutes(app, deps);
  registerAdminAuditRoutes(app, deps);

  return app;
}
