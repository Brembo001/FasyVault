import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  shell,
  Tray,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluatePasswordStrength,
  generateMultiplePasswords,
  generatePassphrase,
} from '../crypto/generator';
import { generateUuid } from '../crypto/cryptoService';
import { VaultDatabase } from '../db/database';
import { exportPasswordsToCsv, importIntoVault } from '../vault/importExport';
import { VaultService } from '../vault/vaultService';
import type {
  AppSettings,
  ImportFormat,
  IdentityEntryInput,
  PassphraseGeneratorOptions,
  PasswordEntryInput,
  PasswordGeneratorOptions,
  PlatformCapabilities,
  SecureNoteInput,
} from '../../shared/types';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let db: VaultDatabase;
let vault: VaultService;

let lastActivityAt = Date.now();
let autoLockTimer: NodeJS.Timeout | null = null;
let clipboardClearTimer: NodeJS.Timeout | null = null;
let lastCopiedSecret: string | null = null;

function getPlatformCapabilities(): PlatformCapabilities {
  return {
    platform: process.platform,
    biometricSupported: false,
    biometricReason:
      'Platform biometric key-unsealing requires OS-native Windows Hello / PAM integration; master password remains authoritative.',
    clipboardAutoClearSupported: true,
    traySupported: true,
  };
}

function createTrayIcon(): Electron.NativeImage {
  // Minimal 16x16 purple shield SVG rendered as data URL for cross-platform tray support
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="#7C5CFC" stroke="#F4F5F8" stroke-width="1.8"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`;
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return nativeImage.createFromDataURL(dataUrl).resize({ width: 16, height: 16 });
}

function showNotification(title: string, body: string): void {
  try {
    const settings = vault.getSettings();
    if (!settings.securityNotifications) return;
    if (Notification.isSupported()) {
      new Notification({ title, body }).show();
    }
  } catch {
    // Ignore notification errors on headless/unsupported systems
  }
}

function createMainWindow(): void {
  const preloadPath = path.join(__dirname, '..', 'preload', 'index.js');
  const settings = vault.getSettings();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: !settings.startMinimized,
    backgroundColor: '#0B0D12',
    title: 'FasyVault — Secure Password Manager',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    const indexHtml = path.join(__dirname, '..', '..', '..', 'dist', 'index.html');
    void mainWindow.loadFile(indexHtml);
  }

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (devServerUrl && url.startsWith(devServerUrl)) return;
    if (url.startsWith('file://')) return;
    event.preventDefault();
  });

  mainWindow.on('close', (event) => {
    const currentSettings = vault.getSettings();
    if (!isQuitting && currentSettings.minimizeToTray && tray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupTray(): void {
  if (tray) return;
  try {
    tray = new Tray(createTrayIcon());
    tray.setToolTip('FasyVault — Secure Password Manager');
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Open FasyVault',
        click: () => {
          if (!mainWindow) createMainWindow();
          mainWindow?.show();
          mainWindow?.focus();
        },
      },
      {
        label: 'Lock Vault Now',
        click: () => {
          vault.lockVault();
        },
      },
      { type: 'separator' },
      {
        label: 'Quit FasyVault',
        click: () => {
          isQuitting = true;
          vault.lockVault();
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(contextMenu);
    tray.on('double-click', () => {
      if (!mainWindow) createMainWindow();
      mainWindow?.show();
      mainWindow?.focus();
    });
  } catch {
    tray = null;
  }
}

function setupAutoLockMonitor(): void {
  if (autoLockTimer) clearInterval(autoLockTimer);
  autoLockTimer = setInterval(() => {
    if (vault.getStatus() !== 'unlocked') return;
    const settings = vault.getSettings();
    if (settings.autoLockMinutes <= 0) return;
    const idleMs = Date.now() - lastActivityAt;
    if (idleMs >= settings.autoLockMinutes * 60_000) {
      vault.lockVault();
      showNotification('FasyVault Locked', 'Your vault was automatically locked due to inactivity.');
    }
  }, 15_000);
}

function registerShortcuts(): void {
  try {
    globalShortcut.register('CommandOrControl+Shift+L', () => {
      if (vault.getStatus() === 'unlocked') {
        vault.lockVault();
        showNotification('FasyVault Locked', 'Vault locked via global shortcut.');
      }
    });
    globalShortcut.register('CommandOrControl+Shift+F', () => {
      if (!mainWindow) createMainWindow();
      if (mainWindow?.isMinimized()) mainWindow.restore();
      mainWindow?.show();
      mainWindow?.focus();
    });
  } catch {
    // Ignore if shortcut is already claimed by OS
  }
}

function registerIpcHandlers(): void {
  ipcMain.on('vault:activity', () => {
    lastActivityAt = Date.now();
  });

  ipcMain.handle('vault:getStatus', () => ({
    status: vault.getStatus(),
    metadata: vault.getMetadata(),
    capabilities: getPlatformCapabilities(),
  }));

  ipcMain.handle('vault:initialize', async (_e, masterPassword: string) => {
    lastActivityAt = Date.now();
    return vault.initializeVault(masterPassword);
  });

  ipcMain.handle('vault:unlock', async (_e, masterPassword: string) => {
    lastActivityAt = Date.now();
    return vault.unlockVault(masterPassword);
  });

  ipcMain.handle('vault:lock', () => {
    vault.lockVault();
    return { ok: true };
  });

  ipcMain.handle('vault:changeMasterPassword', async (_e, currentPw: string, newPw: string) => {
    lastActivityAt = Date.now();
    const res = await vault.changeMasterPassword(currentPw, newPw);
    if (res.ok) {
      showNotification('Master Password Updated', 'Your vault keys have been rotated and re-encrypted.');
    }
    return res;
  });

  ipcMain.handle('vault:verifyIntegrity', () => vault.verifyIntegrity());

  ipcMain.handle('vault:getDashboardSummary', () => {
    lastActivityAt = Date.now();
    return vault.getDashboardSummary();
  });

  // Passwords
  ipcMain.handle('passwords:list', () => {
    lastActivityAt = Date.now();
    return vault.listPasswords();
  });
  ipcMain.handle('passwords:get', (_e, id: string) => {
    lastActivityAt = Date.now();
    return vault.getPassword(id);
  });
  ipcMain.handle('passwords:create', (_e, input: PasswordEntryInput) => {
    lastActivityAt = Date.now();
    return vault.createPassword(input);
  });
  ipcMain.handle('passwords:update', (_e, id: string, input: PasswordEntryInput) => {
    lastActivityAt = Date.now();
    return vault.updatePassword(id, input);
  });
  ipcMain.handle('passwords:delete', (_e, id: string) => {
    lastActivityAt = Date.now();
    vault.deletePassword(id);
    return { ok: true };
  });
  ipcMain.handle('passwords:duplicate', (_e, id: string) => {
    lastActivityAt = Date.now();
    return vault.duplicatePassword(id);
  });
  ipcMain.handle('passwords:toggleFavorite', (_e, id: string) => {
    lastActivityAt = Date.now();
    return vault.togglePasswordFavorite(id);
  });
  ipcMain.handle('vault:markAccessed', (_e, kind: 'password' | 'note' | 'identity', id: string) => {
    lastActivityAt = Date.now();
    vault.markItemAccessed(kind, id);
  });

  // Notes
  ipcMain.handle('notes:list', () => {
    lastActivityAt = Date.now();
    return vault.listNotes();
  });
  ipcMain.handle('notes:create', (_e, input: SecureNoteInput) => {
    lastActivityAt = Date.now();
    return vault.createNote(input);
  });
  ipcMain.handle('notes:update', (_e, id: string, input: SecureNoteInput) => {
    lastActivityAt = Date.now();
    return vault.updateNote(id, input);
  });
  ipcMain.handle('notes:delete', (_e, id: string) => {
    lastActivityAt = Date.now();
    vault.deleteNote(id);
    return { ok: true };
  });
  ipcMain.handle('notes:toggleFavorite', (_e, id: string) => {
    lastActivityAt = Date.now();
    return vault.toggleNoteFavorite(id);
  });

  // Identities
  ipcMain.handle('identities:list', () => {
    lastActivityAt = Date.now();
    return vault.listIdentities();
  });
  ipcMain.handle('identities:create', (_e, input: IdentityEntryInput) => {
    lastActivityAt = Date.now();
    return vault.createIdentity(input);
  });
  ipcMain.handle('identities:update', (_e, id: string, input: IdentityEntryInput) => {
    lastActivityAt = Date.now();
    return vault.updateIdentity(id, input);
  });
  ipcMain.handle('identities:delete', (_e, id: string) => {
    lastActivityAt = Date.now();
    vault.deleteIdentity(id);
    return { ok: true };
  });
  ipcMain.handle('identities:toggleFavorite', (_e, id: string) => {
    lastActivityAt = Date.now();
    return vault.toggleIdentityFavorite(id);
  });

  // Categories
  ipcMain.handle('categories:list', () => vault.listCategories());
  ipcMain.handle('categories:create', (_e, name: string, icon?: string) => {
    lastActivityAt = Date.now();
    return vault.createCategory(name, icon);
  });
  ipcMain.handle('categories:delete', (_e, id: string) => {
    lastActivityAt = Date.now();
    vault.deleteCategory(id);
    return { ok: true };
  });

  // Generator & Health
  ipcMain.handle('generator:passwords', (_e, options: PasswordGeneratorOptions) =>
    generateMultiplePasswords(options)
  );
  ipcMain.handle('generator:passphrase', (_e, options: PassphraseGeneratorOptions) =>
    generatePassphrase(options)
  );
  ipcMain.handle('generator:strength', (_e, password: string) =>
    evaluatePasswordStrength(password)
  );
  ipcMain.handle('health:analyze', (_e, checkBreaches: boolean) => {
    lastActivityAt = Date.now();
    return vault.analyzeSecurityHealth(checkBreaches);
  });

  // Clipboard & External
  ipcMain.handle('system:copySensitive', (_e, value: string) => {
    lastActivityAt = Date.now();
    clipboard.writeText(value);
    lastCopiedSecret = value;
    const settings = vault.getSettings();
    const clearAfterSeconds = settings.clipboardClearSeconds;

    if (clipboardClearTimer) {
      clearTimeout(clipboardClearTimer);
      clipboardClearTimer = null;
    }

    if (clearAfterSeconds > 0) {
      clipboardClearTimer = setTimeout(() => {
        if (lastCopiedSecret !== null && clipboard.readText() === lastCopiedSecret) {
          clipboard.clear();
        }
        lastCopiedSecret = null;
      }, clearAfterSeconds * 1000);
    }

    return { ok: true, clearAfterSeconds };
  });

  ipcMain.handle('system:openExternal', async (_e, rawUrl: string) => {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { ok: false, error: 'Only HTTP/HTTPS URLs are allowed.' };
      }
      await shell.openExternal(parsed.toString());
      return { ok: true };
    } catch {
      return { ok: false, error: 'Invalid URL.' };
    }
  });

  // Import / Export / Backups
  ipcMain.handle('data:import', async (_e, format: ImportFormat) => {
    lastActivityAt = Date.now();
    const ext = format === 'json' ? ['json'] : ['csv'];
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Import Passwords into FasyVault',
      properties: ['openFile'],
      filters: [{ name: format.toUpperCase(), extensions: ext }],
    });
    if (canceled || filePaths.length === 0) return { canceled: true };

    try {
      const content = fs.readFileSync(filePaths[0], 'utf8');
      const result = importIntoVault(vault, content, format);
      return { canceled: false, result };
    } catch (err) {
      return {
        canceled: false,
        error: err instanceof Error ? err.message : 'Failed to read import file.',
      };
    }
  });

  ipcMain.handle('data:exportBackup', async () => {
    lastActivityAt = Date.now();
    const dateStamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export Encrypted FasyVault Backup',
      defaultPath: `fasyvault-backup-${dateStamp}.fvbak`,
      filters: [{ name: 'FasyVault Encrypted Backup', extensions: ['fvbak', 'json'] }],
    });
    if (canceled || !filePath) return { canceled: true };

    try {
      const json = await vault.exportEncryptedBackupJson();
      fs.writeFileSync(filePath, json, { encoding: 'utf8', mode: 0o600 });
      const stats = fs.statSync(filePath);
      vault.recordBackup({
        id: generateUuid(),
        fileName: path.basename(filePath),
        filePath,
        createdAt: new Date().toISOString(),
        sizeBytes: stats.size,
        encrypted: true,
      });
      return { canceled: false, filePath };
    } catch (err) {
      return {
        canceled: false,
        error: err instanceof Error ? err.message : 'Backup export failed.',
      };
    }
  });

  ipcMain.handle('data:exportCsv', async (_e, confirmed: boolean) => {
    lastActivityAt = Date.now();
    if (!confirmed) {
      return { canceled: true, error: 'Explicit confirmation required for plaintext CSV export.' };
    }
    const dateStamp = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Export Unencrypted CSV (Sensitive)',
      defaultPath: `fasyvault-plaintext-${dateStamp}.csv`,
      filters: [{ name: 'CSV File', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return { canceled: true };

    try {
      const csv = exportPasswordsToCsv(vault.listPasswords());
      fs.writeFileSync(filePath, csv, { encoding: 'utf8', mode: 0o600 });
      return { canceled: false, filePath };
    } catch (err) {
      return {
        canceled: false,
        error: err instanceof Error ? err.message : 'CSV export failed.',
      };
    }
  });

  ipcMain.handle('data:listBackups', () => vault.listBackups());

  ipcMain.handle('data:restoreBackup', async (_e, masterPassword: string) => {
    lastActivityAt = Date.now();
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Restore Encrypted FasyVault Backup',
      properties: ['openFile'],
      filters: [{ name: 'FasyVault Encrypted Backup', extensions: ['fvbak', 'json'] }],
    });
    if (canceled || filePaths.length === 0) return { canceled: true, ok: false };

    try {
      const raw = fs.readFileSync(filePaths[0], 'utf8');
      const res = await vault.restoreEncryptedBackupJson(raw, masterPassword);
      return { canceled: false, ...res };
    } catch (err) {
      return {
        canceled: false,
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to restore backup.',
      };
    }
  });

  // Settings & Autofill Architecture
  ipcMain.handle('settings:get', () => vault.getSettings());
  ipcMain.handle('settings:update', (_e, partial: Partial<AppSettings>) => {
    lastActivityAt = Date.now();
    return vault.updateSettings(partial);
  });

  ipcMain.handle('autofill:status', () => ({
    enabled: false,
    supported: false,
    protocolVersion: '1.0-draft',
    statusMessage:
      'Browser extension autofill is intentionally disabled until authenticated local IPC (Native Messaging + ephemeral session keys) is implemented.',
  }));
}

app.whenReady().then(() => {
  const dbPath = path.join(app.getPath('userData'), 'fasyvault.db');
  db = new VaultDatabase(dbPath);
  vault = new VaultService(db);

  vault.onLock(() => {
    mainWindow?.webContents.send('vault:locked');
  });

  registerIpcHandlers();
  setupTray();
  createMainWindow();
  setupAutoLockMonitor();
  registerShortcuts();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    } else {
      mainWindow?.show();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  if (autoLockTimer) clearInterval(autoLockTimer);
  if (clipboardClearTimer) clearTimeout(clipboardClearTimer);
  if (lastCopiedSecret !== null && clipboard.readText() === lastCopiedSecret) {
    clipboard.clear();
  }
  vault?.lockVault();
  db?.close();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  const settings = vault?.getSettings();
  if (process.platform !== 'darwin' && !settings?.minimizeToTray) {
    app.quit();
  }
});
