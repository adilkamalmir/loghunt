import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  scrypt,
  timingSafeEqual,
  createPrivateKey,
  createPublicKey,
  type KeyObject,
} from 'node:crypto';
import { exportJWK, SignJWT, type JSONWebKeySet } from 'jose';
import type { RoleName } from '@loghunt/contracts';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = randomBytes(16).toString('hex');
    scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, derivedKey) => {
        if (err) return reject(err);
        resolve(`scrypt$${salt}$${derivedKey.toString('hex')}`);
      },
    );
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return resolve(false);
    }
    const [, salt, hashHex] = parts;
    const expected = Buffer.from(hashHex, 'hex');
    scrypt(
      password,
      salt,
      expected.length,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, derivedKey) => {
        if (err) return reject(err);
        if (derivedKey.length !== expected.length) return resolve(false);
        resolve(timingSafeEqual(derivedKey, expected));
      },
    );
  });
}

export function generateOpaqueToken(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString('base64url');
  const hash = hashOpaqueToken(raw);
  return { raw, hash };
}

export function hashOpaqueToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export interface IdentityKeyring {
  readonly kid: string;
  signUserAccessToken(claims: {
    sub: string;
    roles: RoleName[];
    sid: string;
    ver: number;
  }): Promise<string>;
  signServiceToken(options: {
    subject: string;
    audience: string;
    scope: string;
  }): Promise<string>;
  getPublicJwks(): Promise<JSONWebKeySet>;
}

export async function createIdentityKeyring(privateKeyPem?: string): Promise<IdentityKeyring> {
  let privateKey: KeyObject;
  let publicKey: KeyObject;

  if (privateKeyPem && privateKeyPem.trim().length > 0) {
    privateKey = createPrivateKey(privateKeyPem);
    publicKey = createPublicKey(privateKey);
  } else {
    const pair = generateKeyPairSync('ed25519');
    privateKey = pair.privateKey;
    publicKey = pair.publicKey;
  }

  const kid = 'loghunt-ed25519-v1';
  const jwk = await exportJWK(publicKey);
  const publicJwks: JSONWebKeySet = {
    keys: [{ ...jwk, kid, alg: 'EdDSA', use: 'sig' }],
  };

  return {
    kid,

    async signUserAccessToken(claims) {
      return new SignJWT({
        roles: claims.roles,
        sid: claims.sid,
        ver: claims.ver,
      })
        .setProtectedHeader({ alg: 'EdDSA', kid })
        .setSubject(claims.sub)
        .setIssuer('loghunt-identity')
        .setAudience('loghunt-api')
        .setIssuedAt()
        .setExpirationTime('10m')
        .sign(privateKey);
    },

    async signServiceToken({ subject, audience, scope }) {
      return new SignJWT({ scope })
        .setProtectedHeader({ alg: 'EdDSA', kid })
        .setSubject(subject)
        .setIssuer('loghunt-identity')
        .setAudience(audience)
        .setIssuedAt()
        .setExpirationTime('60s')
        .sign(privateKey);
    },

    async getPublicJwks() {
      return publicJwks;
    },
  };
}
