import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import {
  createRedactingLogger,
  createTokenVerifier,
  getOrCreateCorrelationId,
  type AuditEventInput,
  type TokenVerifier,
  type UserJwtClaims,
} from '@loghunt/contracts';
import type { IdentityKeyring } from './crypto';
import type { IdentityRepo } from './db';
import type { GoogleIdentityProvider } from './googleIdentity';
import type { GoogleOidcProvider } from './googleOidc';
import type { Mailer } from './mailer';
import { registerAuthRoutes } from './routes/auth';
import { registerForwardingAliasRoutes } from './routes/forwardingAlias';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: UserJwtClaims;
    correlationId: string;
  }
}

export interface IdentityAppDeps {
  repo: IdentityRepo;
  keyring: IdentityKeyring;
  mailer: Mailer;
  emitAudit?: (event: AuditEventInput) => Promise<void>;
  purgeUserRecords?: (userId: string, correlationId: string) => Promise<void>;
  appBaseUrl?: string;
  isProd?: boolean;
  emailVerificationRequired?: boolean;
  googleOidc?: GoogleOidcProvider;
  googleIdentity?: GoogleIdentityProvider;
  inboundEmailDomain?: string;
  inboundSecret?: string;
  extraRoutes?: (
    app: FastifyInstance,
    ctx: {
      repo: IdentityRepo;
      keyring: IdentityKeyring;
      verifier: TokenVerifier;
      emitAudit: (event: AuditEventInput) => Promise<void>;
      purgeUserRecords: (userId: string, correlationId: string) => Promise<void>;
      isProd: boolean;
      googleIdentity?: GoogleIdentityProvider;
    },
  ) => void;
}

export async function buildIdentityApp(deps: IdentityAppDeps): Promise<FastifyInstance> {
  const logger = createRedactingLogger('identity-service');
  const app = Fastify({
    loggerInstance: logger as unknown as FastifyBaseLogger,
  });

  app.register(cookie);

  app.addHook('onRequest', async (request, reply) => {
    const cid = getOrCreateCorrelationId(request.headers['x-correlation-id']);
    request.correlationId = cid;
    reply.header('X-Correlation-Id', cid);
  });

  app.setErrorHandler((err, request, reply) => {
    const errName = err instanceof Error ? err.name : 'Error';
    request.log.error({ err: { name: errName }, correlationId: request.correlationId }, 'Identity error');
    return reply.code(500).send({
      error: 'An unexpected error occurred.',
      code: 'internal_error',
      correlationId: request.correlationId,
    });
  });

  app.get('/health', async () => ({ status: 'ok', service: 'identity-service' }));

  const jwks = await deps.keyring.getPublicJwks();
  const verifier = createTokenVerifier({ localJwks: jwks });
  const emitAudit = deps.emitAudit ?? (async () => {});
  const purgeUserRecords = deps.purgeUserRecords ?? (async () => {});
  const isProd = deps.isProd ?? false;

  registerAuthRoutes(app, {
    repo: deps.repo,
    keyring: deps.keyring,
    mailer: deps.mailer,
    emitAudit,
    appBaseUrl: deps.appBaseUrl ?? 'http://localhost:8080',
    isProd,
    emailVerificationRequired: deps.emailVerificationRequired ?? true,
    googleOidc: deps.googleOidc,
    googleIdentity: deps.googleIdentity,
  });

  registerForwardingAliasRoutes(app, {
    repo: deps.repo,
    verifier,
    emitAudit,
    inboundEmailDomain: deps.inboundEmailDomain,
    inboundSecret: deps.inboundSecret,
  });

  if (deps.extraRoutes) {
    deps.extraRoutes(app, {
      repo: deps.repo,
      keyring: deps.keyring,
      verifier,
      emitAudit,
      purgeUserRecords,
      isProd,
      googleIdentity: deps.googleIdentity,
    });
  }

  return app;
}
