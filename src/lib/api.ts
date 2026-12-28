import type { FasyVaultApi } from '../../shared/types';

declare global {
  interface Window {
    fasyVault: FasyVaultApi;
  }
}

export function getApi(): FasyVaultApi {
  if (!window.fasyVault) {
    throw new Error('FasyVault IPC bridge is unavailable. Run inside Electron.');
  }
  return window.fasyVault;
}
