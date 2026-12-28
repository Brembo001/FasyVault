# Contributing to FasyVault

Thank you for helping improve FasyVault!

## Development Workflow

1. Install dependencies with `pnpm install`.
2. Run typechecking: `pnpm typecheck`
3. Run all security and unit tests: `pnpm test`
4. Build renderer and Electron main process: `pnpm build`

## Security Rules for Contributors

- Never log passwords, derived keys, or decrypted vault payloads.
- Never use `Math.random()` for security-sensitive operations; use `node:crypto`.
- Never expose Node.js primitives or raw SQLite access to the renderer process.
- All new vault fields must be stored inside the AES-256-GCM encrypted payload with AAD binding.
- Include unit and integration tests for any cryptographic, database, or import/export changes.
