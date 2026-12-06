import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export interface EncryptedSensitiveFields {
  organization: string;
  position: string;
  contactMethodDetail: string;
  contactInfo: string;
  jobUrl: string;
  notes: string;
}

export interface FieldCipher {
  readonly activeKeyVersion: string;
  encrypt(fields: EncryptedSensitiveFields): { ciphertext: string; keyVersion: string };
  decrypt(ciphertext: string, keyVersion: string): EncryptedSensitiveFields;
}

export function createFieldCipher(
  keysByVersion: Record<string, string>,
  activeKeyVersion: string = 'v1',
): FieldCipher {
  const parsedKeys = new Map<string, Buffer>();
  for (const [version, hexKey] of Object.entries(keysByVersion)) {
    const buf = Buffer.from(hexKey, 'hex');
    if (buf.length !== 32) {
      throw new Error(`Encryption key for version "${version}" must be 32 bytes (64 hex chars).`);
    }
    parsedKeys.set(version, buf);
  }
  if (!parsedKeys.has(activeKeyVersion)) {
    throw new Error(`Active encryption key version "${activeKeyVersion}" is missing.`);
  }

  return {
    activeKeyVersion,

    encrypt(fields: EncryptedSensitiveFields) {
      const key = parsedKeys.get(activeKeyVersion)!;
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const plaintext = Buffer.from(JSON.stringify(fields), 'utf8');
      const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      const tag = cipher.getAuthTag();
      return {
        ciphertext: `${activeKeyVersion}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`,
        keyVersion: activeKeyVersion,
      };
    },

    decrypt(ciphertext: string, keyVersion: string): EncryptedSensitiveFields {
      const parts = ciphertext.split(':');
      if (parts.length !== 4) {
        throw new Error('Malformed encrypted payload');
      }
      const [embeddedVersion, ivB64, tagB64, dataB64] = parts;
      const effectiveVersion = keyVersion || embeddedVersion;
      const key = parsedKeys.get(effectiveVersion);
      if (!key) {
        throw new Error('Unknown encryption key version');
      }
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
      decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataB64, 'base64')),
        decipher.final(),
      ]);
      return JSON.parse(decrypted.toString('utf8')) as EncryptedSensitiveFields;
    },
  };
}
