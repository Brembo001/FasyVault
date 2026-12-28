# Architecture (`ARCHITECTURE.md`)

## Overview

FasyVault separates untrusted UI rendering from security-sensitive cryptographic and database operations using Electron's process boundary:

- **`electron/main/index.ts`**: Electron main process, window lifecycle, system tray, global shortcuts, auto-lock monitor, clipboard auto-clear, and typed IPC handlers.
- **`electron/preload/index.ts`**: Sandboxed `contextBridge` exposing a minimal `window.fasyVault` API surface.
- **`electron/crypto/`**:
  - `cryptoService.ts` — Argon2id KDF, HKDF-SHA256 key separation, AES-256-GCM envelope encryption, buffer zeroization.
  - `generator.ts` — CSPRNG password/passphrase generator and entropy/strength evaluator.
  - `breachCheck.ts` — k-Anonymity Pwned Passwords range client.
- **`electron/db/database.ts`**: SQLite storage (`node:sqlite` `DatabaseSync`) with `PRAGMA secure_delete = ON`, WAL mode, `PRAGMA integrity_check`, and versioned migrations.
- **`electron/vault/`**:
  - `vaultService.ts` — Vault unlock/lock state machine, encrypted CRUD, master password rotation, health analysis, encrypted backup/restore.
  - `importExport.ts` — RFC 4180 CSV parser and Bitwarden/1Password/JSON/CSV import & export.
- **`src/`**: React + TypeScript + Tailwind CSS UI with 17+ functional screens.

## SQLite Schema

- `schema_migrations`: Tracks applied schema versions.
- `vault_metadata`: Single-row KDF parameters, salt, and `auth_verifier`.
- `categories`: Default (10) and user-created categories.
- `password_entries`, `secure_notes`, `identities`: Store only non-secret indexing metadata (`id`, `category_id`, `favorite`, timestamps) alongside `encrypted_payload`.
- `app_settings`: Application preferences.
- `backups_metadata`: History of exported encrypted backups.
