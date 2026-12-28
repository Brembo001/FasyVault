# Cryptography Design (`CRYPTOGRAPHY.md`)

## Primitives

FasyVault uses established cryptographic primitives only—never custom algorithms:

- **Key Derivation**: `Argon2id` (via Node.js `crypto.argon2` or `@noble/hashes/argon2.js` fallback)
  - Memory cost: `65536` KiB (64 MiB)
  - Time cost: `3` passes
  - Parallelism: `4` lanes
  - Salt: `32` bytes CSPRNG (`crypto.randomBytes(32)`)
- **Key Separation**: `HKDF-SHA256` (`crypto.hkdfSync`)
  - `fasyvault-vault-enc-v1` → `vaultKey` (32 bytes)
  - `fasyvault-auth-verifier-v1` → `authKey` (32 bytes)
  - `fasyvault-integrity-v1` → `integrityKey` (32 bytes)
- **Authenticated Encryption**: `AES-256-GCM` (`node:crypto`)
  - Nonce: `12` bytes CSPRNG per encryption operation (`crypto.randomBytes(12)`)
  - Auth Tag: `16` bytes (`128` bits)
  - Associated Authenticated Data (AAD): Record-scoped context (`password:<id>`, `note:<id>`, `identity:<id>`, `vault:auth_verifier:v1`, `fasyvault:backup:v1`)
- **CSPRNG**: `crypto.randomInt` and `crypto.randomBytes` (never `Math.random()`).

## Versioned Envelope Format

All encrypted payloads use a self-describing versioned envelope:

```text
fv:v1:aes-256-gcm:<base64(nonce)>:<base64(tag)>:<base64(ciphertext)>
```

This allows future migrations to upgraded ciphers (e.g. `xchacha20-poly1305`) or KDF parameters without breaking existing vaults.

## Master Password Rotation

Changing the master password generates a fresh 32-byte salt, derives a new `DerivedKeyRing`, and re-encrypts every vault record with fresh nonces inside a single atomic SQLite transaction (`BEGIN IMMEDIATE ... COMMIT`).
