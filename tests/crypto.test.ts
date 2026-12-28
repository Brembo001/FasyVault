import { describe, expect, it } from 'vitest';
import {
  createAuthVerifier,
  decryptString,
  deriveKeyRing,
  encryptString,
  generateSalt,
  verifyAuthVerifier,
  zeroizeKeyRing,
} from '../electron/crypto/cryptoService';
import {
  evaluatePasswordStrength,
  generateMultiplePasswords,
  generatePassphrase,
  generatePassword,
} from '../electron/crypto/generator';

const FAST_TEST_ARGON2 = {
  memoryCostKiB: 1024,
  timeCost: 1,
  parallelism: 1,
  tagLength: 32,
};

describe('Cryptographic Architecture', () => {
  it('derives independent keys and verifies authentication', async () => {
    const salt = generateSalt();
    const ring = await deriveKeyRing('correct-horse-battery-staple', salt, FAST_TEST_ARGON2);

    expect(ring.vaultKey.length).toBe(32);
    expect(ring.authKey.length).toBe(32);
    expect(ring.integrityKey.length).toBe(32);
    expect(ring.vaultKey.equals(ring.authKey)).toBe(false);
    expect(ring.vaultKey.equals(ring.integrityKey)).toBe(false);

    const verifier = createAuthVerifier(ring.authKey);
    expect(verifyAuthVerifier(verifier, ring.authKey)).toBe(true);

    const wrongRing = await deriveKeyRing('wrong-password', salt, FAST_TEST_ARGON2);
    expect(verifyAuthVerifier(verifier, wrongRing.authKey)).toBe(false);

    zeroizeKeyRing(ring);
    zeroizeKeyRing(wrongRing);
    expect(ring.vaultKey.every((b) => b === 0)).toBe(true);
    expect(ring.authKey.every((b) => b === 0)).toBe(true);
  });

  it('uses unique nonces and rejects tampered ciphertext or mismatched AAD', async () => {
    const salt = generateSalt();
    const ring = await deriveKeyRing('StrongMasterPassword!99', salt, FAST_TEST_ARGON2);

    const env1 = encryptString('super-secret-value', ring.vaultKey, 'password:id-1');
    const env2 = encryptString('super-secret-value', ring.vaultKey, 'password:id-1');

    // Unique nonces -> different envelopes for identical plaintext
    expect(env1).not.toBe(env2);
    const nonce1 = env1.split(':')[3];
    const nonce2 = env2.split(':')[3];
    expect(nonce1).not.toBe(nonce2);

    expect(decryptString(env1, ring.vaultKey, 'password:id-1')).toBe('super-secret-value');

    // Wrong AAD must fail authentication
    expect(() => decryptString(env1, ring.vaultKey, 'password:id-2')).toThrow();

    // Tampered ciphertext must fail authentication
    const parts = env1.split(':');
    const tamperedBytes = Buffer.from(parts[5], 'base64');
    tamperedBytes[0] ^= 0xff;
    parts[5] = tamperedBytes.toString('base64');
    expect(() => decryptString(parts.join(':'), ring.vaultKey, 'password:id-1')).toThrow();

    zeroizeKeyRing(ring);
  });

  it('generates CSPRNG passwords and passphrases within constraints', () => {
    const passwords = generateMultiplePasswords({
      length: 24,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
      excludeAmbiguous: true,
      customCharset: '',
      count: 5,
    });

    expect(passwords).toHaveLength(5);
    for (const pw of passwords) {
      expect(pw).toHaveLength(24);
      expect(pw).not.toMatch(/[0OIl1]/);
    }

    const phrase = generatePassphrase({
      wordCount: 5,
      separator: '-',
      capitalize: true,
      includeNumber: true,
    });
    expect(phrase.split('-')).toHaveLength(5);
    expect(phrase).toMatch(/\d/);

    const weak = evaluatePasswordStrength('123456');
    const strong = evaluatePasswordStrength(generatePassword({
      length: 20,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
      excludeAmbiguous: false,
      customCharset: '',
      count: 1,
    }));
    expect(weak.score).toBeLessThan(30);
    expect(strong.score).toBeGreaterThan(70);
  });
});
