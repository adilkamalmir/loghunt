import { createTokenVerifier, type AuditEventInput } from '@loghunt/contracts';
import { buildGatewayApp, createDefaultFetcher } from './app';
import { ResilientServiceProxy } from './proxy';
import { registerGatewayRoutes } from './routes';

const port = Number(process.env.PORT ?? 3000);
const jwksUrl = process.env.JWKS_URL ?? 'http://identity-service:3001/.well-known/jwks.json';
const identityUrl = process.env.IDENTITY_SERVICE_URL ?? 'http://identity-service:3001';
const recordsUrl = process.env.RECORDS_SERVICE_URL ?? 'http://records-service:3002';
const auditUrl = process.env.AUDIT_SERVICE_URL ?? 'http://audit-service:3003';

const fetcher = createDefaultFetcher();
const verifier = createTokenVerifier({ jwksUrl });
const identityProxy = new ResilientServiceProxy('identity-service', identityUrl, fetcher);
const recordsProxy = new ResilientServiceProxy('records-service', recordsUrl, fetcher);
const auditProxy = new ResilientServiceProxy('audit-service', auditUrl, fetcher);

const app = buildGatewayApp({
  verifier,
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:8080',
  registerRoutes: (instance, v) =>
    registerGatewayRoutes(instance, {
      verifier: v,
      identityProxy,
      recordsProxy,
      auditProxy,
      emitAudit: async (event: AuditEventInput) => {
        instance.log.info({ auditDenial: event.eventType, reasonCode: event.reasonCode });
      },
    }),
});

await app.listen({ port, host: '0.0.0.0' });
