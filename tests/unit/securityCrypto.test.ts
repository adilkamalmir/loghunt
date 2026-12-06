import { generateKeyPairSync } from 'node:crypto';
import { exportJWK } from 'jose';
import { describe, expect, it } from 'vitest';
import {
  auditEventInputSchema,
  createServiceAuditEmitter,
  createTokenVerifier,
  hasPermission,
} from '@loghunt/contracts';
import {
  createIdentityKeyring,
  hashPassword,
  verifyPassword,
} from '../../services/identity-service/src/crypto';
import { createFieldCipher } from '../../services/records-service/src/fieldCrypto';
import { CircuitOpenError, ResilientServiceProxy } from '../../services/api-gateway/src/proxy';

describe('Phase 2 Foundational Security & Crypto', () => {
  it('hashes and verifies passwords with scrypt timing-safely', async () => {
    const hash = await hashPassword('CorrectHorseBattery99!');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('CorrectHorseBattery99!', hash)).toBe(true);
    expect(await verifyPassword('WrongPassword123!', hash)).toBe(false);
  });

  it('encrypts and decrypts sensitive record fields with AES-256-GCM and rejects tampering', () => {
    const cipher = createFieldCipher(
      { v1: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' },
      'v1',
    );
    const { ciphertext, keyVersion } = cipher.encrypt({
      organization: 'Secret Employer Inc.',
      position: 'Engineer',
      contactMethodDetail: '',
      contactInfo: 'hr@secret.ca',
      jobUrl: 'https://secret.ca/job/1',
      notes: 'Confidential notes',
    });

    expect(ciphertext).not.toContain('Secret Employer Inc.');
    expect(ciphertext).not.toContain('Confidential notes');

    const decrypted = cipher.decrypt(ciphertext, keyVersion);
    expect(decrypted.organization).toBe('Secret Employer Inc.');
    expect(decrypted.notes).toBe('Confidential notes');

    // Tamper with ciphertext
    const tampered = `${ciphertext.slice(0, -2)}AA`;
    expect(() => cipher.decrypt(tampered, keyVersion)).toThrow();
  });

  it('signs and verifies Ed25519 user & service JWTs via JWKS', async () => {
    const keyring = await createIdentityKeyring();
    const jwks = await keyring.getPublicJwks();
    const verifier = createTokenVerifier({ localJwks: jwks });

    const userJwt = await keyring.signUserAccessToken({
      sub: '11111111-1111-4111-8111-111111111111',
      roles: ['claimant'],
      sid: '22222222-2222-4222-8222-222222222222',
      ver: 1,
    });
    const claims = await verifier.verifyUserToken(userJwt);
    expect(claims.roles).toEqual(['claimant']);

    const svcJwt = await keyring.signServiceToken({
      subject: 'identity-service',
      audience: 'records-service',
      scope: 'records:purge',
    });
    const svcClaims = await verifier.verifyServiceToken(svcJwt, 'records-service', 'records:purge');
    expect(svcClaims.sub).toBe('identity-service');
    await expect(
      verifier.verifyServiceToken(svcJwt, 'audit-service', 'records:purge'),
    ).rejects.toThrow();
  });

  it('enforces RBAC privacy wall and zero-PII audit schema', () => {
    expect(hasPermission(['claimant'], 'entries:crud')).toBe(true);
    expect(hasPermission(['admin'], 'entries:crud')).toBe(false);
    expect(hasPermission(['admin'], 'backup:crud')).toBe(false);
    expect(hasPermission(['admin'], 'admin:audit:read')).toBe(true);

    expect(
      auditEventInputSchema.safeParse({
        eventType: 'auth.login.failed',
        actorId: 'user@example.com',
        actorRole: 'anonymous',
        targetResource: 'auth:login',
        outcome: 'deny',
        reasonCode: 'invalid_credentials',
        sourceService: 'identity-service',
        correlationId: '11111111-1111-4111-8111-111111111111',
      }).success,
    ).toBe(false);
  });

  it('opens API Gateway circuit breaker after repeated downstream failures', async () => {
    let calls = 0;
    const proxy = new ResilientServiceProxy(
      'records-service',
      'http://records-service:3002',
      async () => {
        calls += 1;
        throw new Error('ECONNREFUSED');
      },
      { failureThreshold: 2, cooldownMs: 60_000 },
    );

    await expect(
      proxy.forward({ method: 'POST', path: '/v1/entries', headers: {} }),
    ).rejects.toThrow();
    await expect(
      proxy.forward({ method: 'POST', path: '/v1/entries', headers: {} }),
    ).rejects.toThrow();
    await expect(
      proxy.forward({ method: 'POST', path: '/v1/entries', headers: {} }),
    ).rejects.toBeInstanceOf(CircuitOpenError);
    expect(calls).toBe(2);
  });

  it('dispatches signed Ed25519 audit:write service JWTs via createServiceAuditEmitter', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const publicJwk = await exportJWK(publicKey);
    const verifier = createTokenVerifier({
      localJwks: { keys: [{ ...publicJwk, kid: 'loghunt-ed25519-v1', alg: 'EdDSA', use: 'sig' }] },
    });

    let capturedAuth = '';
    const emit = createServiceAuditEmitter({
      serviceName: 'records-service',
      auditServiceUrl: 'http://audit-service:3003',
      privateKeyPem: privatePem,
      fetchImpl: (async (_url, init) => {
        const headers = init?.headers as Record<string, string>;
        capturedAuth = headers.authorization;
        return new Response(null, { status: 201 });
      }) as typeof fetch,
    });

    await emit({
      eventType: 'rbac.access.denied',
      actorId: null,
      actorRole: 'anonymous',
      targetResource: 'records:entries',
      outcome: 'deny',
      reasonCode: 'unauthorized',
      sourceService: 'records-service',
      correlationId: '11111111-1111-4111-8111-111111111111',
    });

    expect(capturedAuth.startsWith('Bearer ')).toBe(true);
    const claims = await verifier.verifyServiceToken(
      capturedAuth.slice('Bearer '.length),
      'audit-service',
      'audit:write',
    );
    expect(claims.sub).toBe('records-service');
  });
});
