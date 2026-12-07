import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import {
  createRedactingLogger,
  getOrCreateCorrelationId,
  type AuditEventInput,
  type TokenVerifier,
} from '@loghunt/contracts';
import type { RecordsRepo } from './db';
import type { FieldCipher } from './fieldCrypto';
import { registerEntryRoutes } from './routes/entries';
import { registerEmailDraftRoutes } from './routes/emailDrafts';

export interface RecordsAppDeps {
  repo: RecordsRepo;
  cipher: FieldCipher;
  verifier: TokenVerifier;
  emitAudit?: (event: AuditEventInput) => Promise<void>;
  inboundSecret?: string;
  extraRoutes?: (
    app: FastifyInstance,
    ctx: {
      repo: RecordsRepo;
      cipher: FieldCipher;
      verifier: TokenVerifier;
      emitAudit: (event: AuditEventInput) => Promise<void>;
    },
  ) => void;
}

export function buildRecordsApp(deps: RecordsAppDeps): FastifyInstance {
  const logger = createRedactingLogger('records-service');
  const app = Fastify({
    loggerInstance: logger as unknown as FastifyBaseLogger,
    bodyLimit: 5 * 1024 * 1024 + 64 * 1024,
  });

  app.addHook('onRequest', async (request, reply) => {
    const cid = getOrCreateCorrelationId(request.headers['x-correlation-id']);
    request.correlationId = cid;
    reply.header('X-Correlation-Id', cid);
  });

  app.setErrorHandler((err, request, reply) => {
    const errName = err instanceof Error ? err.name : 'Error';
    request.log.error({ err: { name: errName }, correlationId: request.correlationId }, 'Records error');
    if ((err as { statusCode?: number }).statusCode === 413) {
      return reply.code(413).send({
        error: 'Payload exceeds 5 MB limit.',
        code: 'payload_too_large',
        correlationId: request.correlationId,
      });
    }
    return reply.code(500).send({
      error: 'An unexpected error occurred.',
      code: 'internal_error',
      correlationId: request.correlationId,
    });
  });

  app.get('/health', async () => ({ status: 'ok', service: 'records-service' }));

  const emitAudit = deps.emitAudit ?? (async () => {});
  registerEntryRoutes(app, {
    repo: deps.repo,
    cipher: deps.cipher,
    verifier: deps.verifier,
    emitAudit,
  });

  registerEmailDraftRoutes(app, {
    repo: deps.repo,
    cipher: deps.cipher,
    verifier: deps.verifier,
    emitAudit,
    inboundSecret: deps.inboundSecret,
  });

  if (deps.extraRoutes) {
    deps.extraRoutes(app, {
      repo: deps.repo,
      cipher: deps.cipher,
      verifier: deps.verifier,
      emitAudit,
    });
  }

  return app;
}
