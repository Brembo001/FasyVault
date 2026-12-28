import crypto from 'node:crypto';

export const ENVELOPE_VERSION = 'v1';
export const CIPHER_ALGO = 'aes-256-gcm' as const;
export const NONCE_BYTES = 12; // 96-bit standard for AES-GCM
export const TAG_BYTES = 16; // 128-bit GCM auth tag
export const SALT_BYTES = 32; // 256-bit random salt
export const KEY_BYTES = 32; // 256-bit symmetric key

export interface Argon2Params {
  memoryCostKiB: number;
  timeCost: number;
  parallelism: number;
  tagLength: number;
}

export const DEFAULT_ARGON2_PARAMS: Argon2Params = {
  memoryCostKiB: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 4,
  tagLength: KEY_BYTES,
};

export interface DerivedKeyRing {
  vaultKey: Buffer;
  authKey: Buffer;
  integrityKey: Buffer;
}

/**
 * Overwrites a Buffer's contents with zeros to minimize secret lifetime in memory.
 */
export function zeroizeBuffer(buf: Buffer | null | undefined): void {
  if (buf && Buffer.isBuffer(buf)) {
    buf.fill(0);
  }
}

export function zeroizeKeyRing(ring: DerivedKeyRing | null | undefined): void {
  if (!ring) return;
  zeroizeBuffer(ring.vaultKey);
  zeroizeBuffer(ring.authKey);
  zeroizeBuffer(ring.integrityKey);
}

export function generateSalt(): Buffer {
  return crypto.randomBytes(SALT_BYTES);
}

export function generateUuid(): string {
  return crypto.randomUUID();
}

/**
 * Derives a 32-byte Master Key from the user's master password + salt using Argon2id,
 * then derives independent domain-separated keys via HKDF-SHA256.
 *
 * Uses Node.js built-in OpenSSL Argon2id (`crypto.argon2`), or falls back to
 * `@noble/hashes/argon2.js` if running on an older Node runtime without `crypto.argon2`.
 */
export async function deriveKeyRing(
  masterPassword: string,
  salt: Buffer,
  params: Argon2Params = DEFAULT_ARGON2_PARAMS
): Promise<DerivedKeyRing> {
  if (!masterPassword || masterPassword.length === 0) {
    throw new Error('Master password must not be empty');
  }
  if (salt.length < 16) {
    throw new Error('Salt must be at least 16 bytes');
  }

  const passwordBuf = Buffer.from(masterPassword, 'utf8');
  let masterKey: Buffer;

  try {
    const nodeCrypto = crypto as unknown as {
      argon2?: (
        algorithm: 'argon2id' | 'argon2i' | 'argon2d',
        options: {
          message: Buffer;
          nonce: Buffer;
          parallelism: number;
          tagLength: number;
          memory: number;
          passes: number;
        },
        callback: (err: Error | null, derivedKey: Buffer) => void
      ) => void;
    };

    if (typeof nodeCrypto.argon2 === 'function') {
      masterKey = await new Promise<Buffer>((resolve, reject) => {
        nodeCrypto.argon2!(
          'argon2id',
          {
            message: passwordBuf,
            nonce: salt,
            parallelism: params.parallelism,
            tagLength: params.tagLength,
            memory: params.memoryCostKiB,
            passes: params.timeCost,
          },
          (err, derivedKey) => {
            if (err) reject(err);
            else resolve(derivedKey);
          }
        );
      });
    } else {
      // Fallback for Node < 24.7 (if ever needed): @noble/hashes/argon2.js
      const mod = await import('@noble/hashes/argon2.js');
      const raw = mod.argon2id(passwordBuf, salt, {
        m: params.memoryCostKiB,
        t: params.timeCost,
        p: params.parallelism,
        dkLen: params.tagLength,
      });
      masterKey = Buffer.from(raw);
    }

    const vaultKey = Buffer.from(
      crypto.hkdfSync('sha256', masterKey, salt, Buffer.from('fasyvault-vault-enc-v1', 'utf8'), KEY_BYTES)
    );
    const authKey = Buffer.from(
      crypto.hkdfSync('sha256', masterKey, salt, Buffer.from('fasyvault-auth-verifier-v1', 'utf8'), KEY_BYTES)
    );
    const integrityKey = Buffer.from(
      crypto.hkdfSync('sha256', masterKey, salt, Buffer.from('fasyvault-integrity-v1', 'utf8'), KEY_BYTES)
    );

    return { vaultKey, authKey, integrityKey };
  } finally {
    zeroizeBuffer(passwordBuf);
    // @ts-expect-error masterKey may be assigned before finally
    if (typeof masterKey !== 'undefined') zeroizeBuffer(masterKey);
  }
}

/**
 * Encrypts a UTF-8 plaintext string with AES-256-GCM and a fresh 96-bit CSPRNG nonce.
 * Returns a versioned envelope: `fv:v1:aes-256-gcm:<nonceB64>:<tagB64>:<ciphertextB64>`.
 */
export function encryptString(plaintext: string, key: Buffer, aadContext: string): string {
  if (key.length !== KEY_BYTES) {
    throw new Error(`Invalid encryption key length: expected ${KEY_BYTES} bytes`);
  }

  const nonce = crypto.randomBytes(NONCE_BYTES);
  const cipher = crypto.createCipheriv(CIPHER_ALGO, key, nonce, {
    authTagLength: TAG_BYTES,
  });
  cipher.setAAD(Buffer.from(aadContext, 'utf8'));

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `fv:${ENVELOPE_VERSION}:${CIPHER_ALGO}:${nonce.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a versioned envelope produced by `encryptString`.
 * Throws if the envelope is malformed, tampered with, or AAD/key does not match.
 */
export function decryptString(envelope: string, key: Buffer, aadContext: string): string {
  if (key.length !== KEY_BYTES) {
    throw new Error(`Invalid decryption key length: expected ${KEY_BYTES} bytes`);
  }

  const parts = envelope.split(':');
  if (parts.length !== 6 || parts[0] !== 'fv' || parts[1] !== ENVELOPE_VERSION || parts[2] !== CIPHER_ALGO) {
    throw new Error('Unsupported or malformed encryption envelope');
  }

  const nonce = Buffer.from(parts[3], 'base64');
  const tag = Buffer.from(parts[4], 'base64');
  const ciphertext = Buffer.from(parts[5], 'base64');

  if (nonce.length !== NONCE_BYTES || tag.length !== TAG_BYTES) {
    throw new Error('Invalid nonce or authentication tag length');
  }

  const decipher = crypto.createDecipheriv(CIPHER_ALGO, key, nonce, {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(Buffer.from(aadContext, 'utf8'));
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  try {
    return decrypted.toString('utf8');
  } finally {
    zeroizeBuffer(decrypted);
  }
}

export function encryptJson<T>(value: T, key: Buffer, aadContext: string): string {
  return encryptString(JSON.stringify(value), key, aadContext);
}

export function decryptJson<T>(envelope: string, key: Buffer, aadContext: string): T {
  const json = decryptString(envelope, key, aadContext);
  return JSON.parse(json) as T;
}

const AUTH_SENTINEL = 'FASYVAULT_AUTH_VERIFIED_V1';

/**
 * Creates an authenticated verifier envelope encrypted with `authKey` (never the master password).
 */
export function createAuthVerifier(authKey: Buffer): string {
  return encryptString(AUTH_SENTINEL, authKey, 'vault:auth_verifier:v1');
}

/**
 * Verifies that `authKey` decrypts the stored verifier envelope and matches the sentinel.
 */
export function verifyAuthVerifier(verifierEnvelope: string, authKey: Buffer): boolean {
  try {
    const plaintext = decryptString(verifierEnvelope, authKey, 'vault:auth_verifier:v1');
    const a = Buffer.from(plaintext, 'utf8');
    const b = Buffer.from(AUTH_SENTINEL, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Computes an HMAC-SHA256 tag for database/backup integrity verification.
 */
export function computeIntegrityHmac(data: string, integrityKey: Buffer): string {
  return crypto.createHmac('sha256', integrityKey).update(data, 'utf8').digest('hex');
}
