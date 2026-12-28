# Installation Guide

## Prerequisites

- **Node.js**: v22.12+ or v24+/v26+ (includes `node:sqlite`)
- **pnpm**: v10+ (`npm install -g pnpm`)

## Windows

1. Clone or download the repository:
   ```powershell
   git clone https://github.com/Brembo001/FasyVault.git
   cd FasyVault
   ```
2. Install dependencies:
   ```powershell
   pnpm install
   ```
3. Run tests and build:
   ```powershell
   pnpm test
   pnpm build
   ```
4. Launch FasyVault:
   ```powershell
   pnpm start
   ```

## Linux

1. Ensure system libraries required by Electron (GTK3, NSS, libnotify, libsecret/X11 or Wayland) are installed.
2. Install dependencies and build:
   ```bash
   pnpm install
   pnpm test
   pnpm build
   pnpm start
   ```

## Vault Data Location

- **Windows**: `%APPDATA%\fasyvault\fasyvault.db`
- **Linux**: `~/.config/fasyvault/fasyvault.db`
