import { contextBridge, ipcRenderer } from 'electron';
import type { FasyVaultApi } from '../../shared/types';

const api: FasyVaultApi = {
  // Vault & Auth
  getVaultStatus: () => ipcRenderer.invoke('vault:getStatus'),
  initializeVault: (masterPassword) => ipcRenderer.invoke('vault:initialize', masterPassword),
  unlockVault: (masterPassword) => ipcRenderer.invoke('vault:unlock', masterPassword),
  lockVault: () => ipcRenderer.invoke('vault:lock'),
  changeMasterPassword: (currentPassword, newPassword) =>
    ipcRenderer.invoke('vault:changeMasterPassword', currentPassword, newPassword),
  verifyDatabaseIntegrity: () => ipcRenderer.invoke('vault:verifyIntegrity'),

  // Dashboard
  getDashboardSummary: () => ipcRenderer.invoke('vault:getDashboardSummary'),

  // Passwords
  listPasswords: () => ipcRenderer.invoke('passwords:list'),
  getPassword: (id) => ipcRenderer.invoke('passwords:get', id),
  createPassword: (input) => ipcRenderer.invoke('passwords:create', input),
  updatePassword: (id, input) => ipcRenderer.invoke('passwords:update', id, input),
  deletePassword: (id) => ipcRenderer.invoke('passwords:delete', id),
  duplicatePassword: (id) => ipcRenderer.invoke('passwords:duplicate', id),
  togglePasswordFavorite: (id) => ipcRenderer.invoke('passwords:toggleFavorite', id),
  markItemAccessed: (kind, id) => ipcRenderer.invoke('vault:markAccessed', kind, id),

  // Notes
  listNotes: () => ipcRenderer.invoke('notes:list'),
  createNote: (input) => ipcRenderer.invoke('notes:create', input),
  updateNote: (id, input) => ipcRenderer.invoke('notes:update', id, input),
  deleteNote: (id) => ipcRenderer.invoke('notes:delete', id),
  toggleNoteFavorite: (id) => ipcRenderer.invoke('notes:toggleFavorite', id),

  // Identities
  listIdentities: () => ipcRenderer.invoke('identities:list'),
  createIdentity: (input) => ipcRenderer.invoke('identities:create', input),
  updateIdentity: (id, input) => ipcRenderer.invoke('identities:update', id, input),
  deleteIdentity: (id) => ipcRenderer.invoke('identities:delete', id),
  toggleIdentityFavorite: (id) => ipcRenderer.invoke('identities:toggleFavorite', id),

  // Categories
  listCategories: () => ipcRenderer.invoke('categories:list'),
  createCategory: (name, icon) => ipcRenderer.invoke('categories:create', name, icon),
  deleteCategory: (id) => ipcRenderer.invoke('categories:delete', id),

  // Generator & Health
  generatePasswords: (options) => ipcRenderer.invoke('generator:passwords', options),
  generatePassphrase: (options) => ipcRenderer.invoke('generator:passphrase', options),
  evaluatePasswordStrength: (password) => ipcRenderer.invoke('generator:strength', password),
  analyzeSecurityHealth: (checkBreaches) => ipcRenderer.invoke('health:analyze', checkBreaches),

  // Clipboard & External
  copySensitiveToClipboard: (value) => ipcRenderer.invoke('system:copySensitive', value),
  openExternalUrl: (url) => ipcRenderer.invoke('system:openExternal', url),

  // Import / Export / Backups
  selectAndImportFile: (format) => ipcRenderer.invoke('data:import', format),
  exportEncryptedBackup: () => ipcRenderer.invoke('data:exportBackup'),
  exportPlaintextCsv: (confirmed) => ipcRenderer.invoke('data:exportCsv', confirmed),
  listBackups: () => ipcRenderer.invoke('data:listBackups'),
  restoreEncryptedBackup: (masterPassword) => ipcRenderer.invoke('data:restoreBackup', masterPassword),

  // Settings & System
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial) => ipcRenderer.invoke('settings:update', partial),
  getBrowserAutofillStatus: () => ipcRenderer.invoke('autofill:status'),
  onVaultLocked: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('vault:locked', handler);
    return () => ipcRenderer.removeListener('vault:locked', handler);
  },
  notifyUserActivity: () => ipcRenderer.send('vault:activity'),
};

contextBridge.exposeInMainWorld('fasyVault', api);
