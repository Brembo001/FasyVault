# FasyVault

**FasyVault** is a privacy-first, local-first, zero-knowledge desktop password manager built with **Electron**, **Node.js**, **React**, **TypeScript**, **Tailwind CSS**, and **SQLite**.

## Features

- **Zero-Knowledge Encryption**: Argon2id key derivation + HKDF-SHA256 key separation + AES-256-GCM authenticated encryption with AAD context binding.
- **Password Vault**: Full CRUD, custom fields, tags, categories, favorites, instant local search, reveal/hide, website launch, and auto-clearing clipboard.
- **CSPRNG Generator**: Cryptographically secure password (8–128 chars, custom charsets, ambiguous exclusion, batch mode) and Diceware passphrase generator using `crypto.randomInt`.
- **Encrypted Secure Notes & Identities**: Plain-text/rich-text notes, personal profiles, government IDs, and masked payment cards.
- **Password Health Analyzer**: Detects weak, short, and reused passwords locally, plus optional privacy-preserving k-anonymity breach checking.
- **Import / Export**: Bitwarden CSV, 1Password CSV, generic CSV, JSON import; Argon2id + AES-256-GCM encrypted `.fvbak` backups; and gated plaintext CSV export.
- **Desktop Integration**: System tray, minimize-to-tray, configurable auto-lock timer, global shortcuts (`Ctrl/Cmd+Shift+L` to lock, `Ctrl/Cmd+Shift+F` to focus), and native notifications.

## Quick Start

See [INSTALLATION.md](./INSTALLATION.md) for Windows and Linux setup instructions.

```bash
pnpm install
pnpm test
pnpm start
```

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System, IPC, and SQLite database design
- [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) — Cryptographic primitives, key hierarchy, and limitations
- [SECURITY.md](./SECURITY.md) — Threat model, security guarantees, and vulnerability reporting
- [INSTALLATION.md](./INSTALLATION.md) — Windows & Linux installation and build guide
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Development workflow and coding standards
- [LICENSE](./LICENSE) — MIT License
