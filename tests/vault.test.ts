import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { VaultDatabase } from '../electron/db/database';
import { VaultService } from '../electron/vault/vaultService';

const tempFiles: string[] = [];

function createTempDbPath(): string {
  const p = path.join(os.tmpdir(), `fasyvault-test-${Date.now()}-${Math.random().toString(16).slice(2)}.db`);
  tempFiles.push(p);
  return p;
}

afterEach(() => {
  for (const f of tempFiles.splice(0)) {
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        if (fs.existsSync(f + suffix)) fs.unlinkSync(f + suffix);
      } catch {
        // ignore cleanup errors
      }
    }
  }
});

describe('VaultDatabase & VaultService Security', () => {
  it('runs migrations, verifies integrity, and rejects wrong master passwords', async () => {
    const dbPath = createTempDbPath();
    const db = new VaultDatabase(dbPath);
    const vault = new VaultService(db);

    expect(vault.getStatus()).toBe('uninitialized');
    expect(db.listCategories().length).toBe(10);
    expect(db.verifyIntegrity().ok).toBe(true);

    const init = await vault.initializeVault('MasterPass!2026');
    expect(init.ok).toBe(true);
    expect(vault.getStatus()).toBe('unlocked');

    vault.lockVault();
    expect(vault.getStatus()).toBe('locked');
    expect(() => vault.listPasswords()).toThrow('Vault is locked');

    const badUnlock = await vault.unlockVault('WrongMasterPass');
    expect(badUnlock.ok).toBe(false);
    expect(vault.getStatus()).toBe('locked');

    const goodUnlock = await vault.unlockVault('MasterPass!2026');
    expect(goodUnlock.ok).toBe(true);
    expect(vault.getStatus()).toBe('unlocked');

    db.close();
  });

  it('never stores plaintext secrets in SQLite and supports CRUD + master password rotation', async () => {
    const dbPath = createTempDbPath();
    const db = new VaultDatabase(dbPath);
    const vault = new VaultService(db);

    await vault.initializeVault('InitialMaster!123');

    const created = vault.createPassword({
      title: 'Production Server',
      websiteName: 'AWS',
      websiteUrl: 'https://console.aws.amazon.com',
      username: 'ops-admin',
      email: 'ops@fasyvault.local',
      password: 'UltraSecretRootPassword!987',
      categoryId: 'cat-servers',
      tags: ['prod', 'ssh'],
      notes: 'Do not share',
      favorite: true,
      customFields: [{ id: 'cf1', label: 'PIN', value: '994422', type: 'hidden' }],
    });

    const note = vault.createNote({
      title: 'Recovery Codes',
      content: 'SECRET-RECOVERY-CODE-XYZ-999',
      format: 'plain',
      categoryId: 'cat-personal',
      tags: ['recovery'],
      favorite: false,
    });

    // Inspect raw SQLite rows directly to ensure zero plaintext leakage
    const rawDb = new DatabaseSync(dbPath);
    const rawPw = rawDb.prepare('SELECT encrypted_payload FROM password_entries WHERE id = ?').get(created.id) as {
      encrypted_payload: string;
    };
    const rawNote = rawDb.prepare('SELECT encrypted_payload FROM secure_notes WHERE id = ?').get(note.id) as {
      encrypted_payload: string;
    };
    rawDb.close();

    expect(rawPw.encrypted_payload).toMatch(/^fv:v1:aes-256-gcm:/);
    expect(rawPw.encrypted_payload).not.toContain('UltraSecretRootPassword!987');
    expect(rawPw.encrypted_payload).not.toContain('ops-admin');
    expect(rawNote.encrypted_payload).not.toContain('SECRET-RECOVERY-CODE-XYZ-999');

    // Rotate master password
    const rotate = await vault.changeMasterPassword('InitialMaster!123', 'RotatedMaster!456');
    expect(rotate.ok).toBe(true);

    vault.lockVault();
    expect((await vault.unlockVault('InitialMaster!123')).ok).toBe(false);
    expect((await vault.unlockVault('RotatedMaster!456')).ok).toBe(true);

    const decrypted = vault.getPassword(created.id);
    expect(decrypted?.password).toBe('UltraSecretRootPassword!987');
    expect(vault.listNotes()[0].content).toBe('SECRET-RECOVERY-CODE-XYZ-999');

    // Backup & Restore
    const backupJson = await vault.exportEncryptedBackupJson();
    expect(backupJson).not.toContain('UltraSecretRootPassword!987');
    vault.deletePassword(created.id);
    expect(vault.listPasswords()).toHaveLength(0);

    const restored = await vault.restoreEncryptedBackupJson(backupJson, 'RotatedMaster!456');
    expect(restored.ok).toBe(true);
    expect(vault.listPasswords()).toHaveLength(1);
    expect(vault.listPasswords()[0].password).toBe('UltraSecretRootPassword!987');

    db.close();
  });
});
