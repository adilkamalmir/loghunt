import { randomUUID } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, type JSONWebKeySet, createLocalJWKSet } from 'jose';
import pino, { type Logger } from 'pino';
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
