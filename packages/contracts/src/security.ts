import { createPrivateKey, randomUUID } from 'node:crypto';
import {
  createLocalJWKSet,
  createRemoteJWKSet,
  jwtVerify,
  SignJWT,
  type JSONWebKeySet,
} from 'jose';
import pino, { type Logger } from 'pino';
import type { AuditEventInput } from './audit';
import {
  serviceJwtClaimsSchema,
  userJwtClaimsSchema,
  type ServiceJwtClaims,
  type UserJwtClaims,
} from './rbac';

export function createRedactingLogger(serviceName: string, level: string = 'info'): Logger {
  return pino({
    name: serviceName,
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        '*.password',
        '*.passwordHash',
        '*.token',
        '*.refreshToken',
        '*.accessToken',
        '*.email',
        '*.notes',
        '*.organization',
        '*.encryptedPayload',
        '*.claimantName',
      ],
      censor: '[REDACTED]',
    },
  });
}

export function getOrCreateCorrelationId(headerValue: string | string[] | undefined): string {
  const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (raw && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw)) {
    return raw;
  }
  return randomUUID();
}

export type JwksKeyProvider = ReturnType<typeof createRemoteJWKSet> | ReturnType<typeof createLocalJWKSet>;

export interface TokenVerifier {
  verifyUserToken(token: string): Promise<UserJwtClaims>;
  verifyServiceToken(token: string, expectedAudience: string, requiredScope: string): Promise<ServiceJwtClaims>;
}

export function createTokenVerifier(options: {
  jwksUrl?: string;
  localJwks?: JSONWebKeySet;
  issuer?: string;
  userAudience?: string;
}): TokenVerifier {
  const issuer = options.issuer ?? 'loghunt-identity';
  const userAudience = options.userAudience ?? 'loghunt-api';

  const keyProvider: JwksKeyProvider = options.localJwks
    ? createLocalJWKSet(options.localJwks)
    : createRemoteJWKSet(new URL(options.jwksUrl ?? 'http://identity-service:3001/.well-known/jwks.json'));

  return {
    async verifyUserToken(token: string): Promise<UserJwtClaims> {
      const { payload } = await jwtVerify(token, keyProvider, {
        issuer,
        audience: userAudience,
        algorithms: ['EdDSA'],
      });
      return userJwtClaimsSchema.parse(payload);
    },

    async verifyServiceToken(
      token: string,
      expectedAudience: string,
      requiredScope: string,
    ): Promise<ServiceJwtClaims> {
      const { payload } = await jwtVerify(token, keyProvider, {
        issuer,
        audience: expectedAudience,
        algorithms: ['EdDSA'],
      });
      const parsed = serviceJwtClaimsSchema.parse(payload);
      const scopes = parsed.scope.split(' ');
      if (!scopes.includes(requiredScope)) {
        throw new Error('Missing required service scope');
      }
      return parsed;
    },
  };
}

export function buildPgPoolConfig(
  databaseUrl: string,
  options: { sslCaPem?: string; sslRejectUnauthorized?: string } = {},
): { connectionString: string; ssl?: { ca?: string; rejectUnauthorized: boolean } } {
  const ca = options.sslCaPem?.trim();
  if (ca) {
    return {
      connectionString: databaseUrl,
      ssl: { ca, rejectUnauthorized: true },
    };
  }
  if (options.sslRejectUnauthorized === 'false') {
    let cleanUrl = databaseUrl;
    try {
      const parsed = new URL(databaseUrl);
      parsed.searchParams.delete('sslmode');
      cleanUrl = parsed.toString();
    } catch {
      cleanUrl = databaseUrl;
    }
    return {
      connectionString: cleanUrl,
      ssl: { rejectUnauthorized: false },
    };
  }
  return { connectionString: databaseUrl };
}

export function createServiceAuditEmitter(options: {
  serviceName: string;
  auditServiceUrl: string;
  privateKeyPem?: string;
  kid?: string;
  logger?: Logger;
  fetchImpl?: typeof fetch;
}): (event: AuditEventInput) => Promise<void> {
  const trimmedKey = options.privateKeyPem?.trim();
  const privateKey = trimmedKey ? createPrivateKey(trimmedKey) : null;
  const kid = options.kid ?? 'loghunt-ed25519-v1';
  const fetchFn = options.fetchImpl ?? fetch;

  if (!privateKey) {
    options.logger?.warn(
      { serviceName: options.serviceName },
      'ED25519_PRIVATE_KEY_PEM not set; remote audit dispatch disabled',
    );
  }

  return async (event: AuditEventInput): Promise<void> => {
    if (!privateKey) {
      options.logger?.info(
        { auditEvent: event.eventType, reasonCode: event.reasonCode },
        'Local audit event (remote dispatch disabled)',
      );
      return;
    }

    try {
      const token = await new SignJWT({ scope: 'audit:write' })
        .setProtectedHeader({ alg: 'EdDSA', kid })
        .setSubject(options.serviceName)
        .setIssuer('loghunt-identity')
        .setAudience('audit-service')
        .setIssuedAt()
        .setExpirationTime('60s')
        .sign(privateKey);

      const res = await fetchFn(`${options.auditServiceUrl}/internal/v1/audit-events`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-correlation-id': event.correlationId,
        },
        body: JSON.stringify(event),
      });
      if (!res.ok) {
        options.logger?.warn(
          { status: res.status, auditEvent: event.eventType, reasonCode: event.reasonCode },
          'Audit service rejected internal audit event',
        );
      }
    } catch {
      options.logger?.warn(
        { auditEvent: event.eventType, reasonCode: event.reasonCode },
        'Failed to dispatch internal audit event',
      );
    }
  };
}
