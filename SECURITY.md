# Security Policy

## Security Model

FasyVault is designed around a **local-first, zero-knowledge** security model:

1. **Master Password Never Stored**: The user's master password is never persisted to disk, logs, or SQLite.
2. **Pre-Decryption Authentication**: Unlocking verifies an `auth_verifier` envelope derived from an independent `authKey` before any vault records are decrypted.
3. **Encrypted SQLite Storage**: Every password entry, secure note, and identity payload is encrypted with AES-256-GCM and AAD context binding before being written to SQLite.
4. **Process Isolation**: Electron's renderer process runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and strict Content Security Policy (CSP).
5. **Memory Zeroization**: Derived key buffers (`vaultKey`, `authKey`, `integrityKey`) are overwritten with zeros (`Buffer.fill(0)`) when locking the vault or exiting.
6. **k-Anonymity Breach Checking**: Optional breach checks compute SHA-1 locally and transmit only the 5-character hex prefix to the Pwned Passwords range API.

## Known Limitations

- **Independent Audit**: FasyVault has not yet undergone a formal third-party cryptographic audit. Do not treat it as certified for regulated high-assurance environments without independent review.
- **JavaScript/V8 String Immutability**: While Node.js `Buffer` keys are explicitly zeroized on lock, JavaScript strings in V8 (including IPC payloads and React state while unlocked) are garbage-collected rather than deterministically scrubbed. Locking the vault clears React state and triggers key zeroization.
- **Biometric Unlock**: Disabled until OS-native hardware-backed key sealing (Windows Hello / Linux Secret Service) is integrated.
- **Browser Extension Autofill**: Disabled by default until an authenticated local IPC protocol is finalized.

## Reporting a Vulnerability

Please do not open public GitHub issues for sensitive security vulnerabilities. Report security issues privately to the repository maintainers with reproduction steps and impact details.
