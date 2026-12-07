import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import {
  createRedactingLogger,
  getOrCreateCorrelationId,
  type TokenVerifier,
} from '@loghunt/contracts';
import type { DownstreamFetcher, ProxyResponse } from './proxy';

export function createDefaultFetcher(): DownstreamFetcher {
  return async (url, init) => {
    const response = await fetch(url, {
      method: init.method,
      headers: init.headers,
      body: init.body,
      redirect: 'manual',
      signal: init.signal,
    });
    const body = await response.text();
    const headers: Record<string, string | string[]> = {};
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });
    const getSetCookie = (response.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
    if (typeof getSetCookie === 'function') {
      const cookies = getSetCookie.call(response.headers);
      if (cookies.length > 0) {
        headers['set-cookie'] = cookies;
      }
    }
    return { status: response.status, headers, body };
  };
}

export interface GatewayAppDeps {
  verifier: TokenVerifier;
  corsOrigin?: string;
  registerRoutes?: (app: FastifyInstance, verifier: TokenVerifier) => void;
}

export function buildGatewayApp(deps: GatewayAppDeps): FastifyInstance {
  const logger = createRedactingLogger('api-gateway');
  const app = Fastify({
    loggerInstance: logger as unknown as FastifyBaseLogger,
    bodyLimit: 5 * 1024 * 1024 + 64 * 1024,
  });

  app.register(helmet, {
    contentSecurityPolicy: false,
  });
  const rawCors = deps.corsOrigin ?? process.env.CORS_ALLOWED_ORIGINS ?? 'https://loghunt.github.io,http://localhost:8080';
  const parsedOrigins = rawCors
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.register(cors, {
    origin: parsedOrigins.length === 1 ? parsedOrigins[0] : parsedOrigins,
    credentials: true,
  });
  app.register(cookie);
  app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  });

  app.addHook('onRequest', async (request, reply) => {
    const cid = getOrCreateCorrelationId(request.headers['x-correlation-id']);
    request.correlationId = cid;
    reply.header('X-Correlation-Id', cid);
  });

  app.setErrorHandler((err, request, reply) => {
    const errName = err instanceof Error ? err.name : 'Error';
    request.log.error({ err: { name: errName }, correlationId: request.correlationId }, 'Gateway error');
    if ((err as { statusCode?: number }).statusCode === 413) {
      return reply.code(413).send({
        error: 'Payload exceeds maximum allowed size.',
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

  app.get('/api/v1/health', async () => ({
    status: 'ok',
    service: 'api-gateway',
  }));

  if (deps.registerRoutes) {
    deps.registerRoutes(app, deps.verifier);
  }

  return app;
}

export function sendProxyReply(
  reply: { code: (s: number) => unknown; header: (k: string, v: string | string[]) => unknown; send: (b?: string) => unknown },
  res: ProxyResponse,
) {
  const contentType = res.headers['content-type'];
  if (contentType) {
    reply.header('content-type', contentType);
  }
  const setCookie = res.headers['set-cookie'];
  if (setCookie) {
    reply.header('set-cookie', setCookie);
  }
  const location = res.headers['location'];
  if (location) {
    reply.header('location', location);
  }
  reply.code(res.status);
  return reply.send(res.body);
}
