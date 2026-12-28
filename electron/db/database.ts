import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings, BackupMetadata, Category } from '../../shared/types';

export const DEFAULT_CATEGORIES: Array<{ id: string; name: string; icon: string }> = [
  { id: 'cat-personal', name: 'Personal', icon: 'User' },
  { id: 'cat-work', name: 'Work', icon: 'Briefcase' },
  { id: 'cat-social', name: 'Social Media', icon: 'Share2' },
  { id: 'cat-email', name: 'Email', icon: 'Mail' },
  { id: 'cat-banking', name: 'Banking', icon: 'Landmark' },
  { id: 'cat-shopping', name: 'Shopping', icon: 'ShoppingBag' },
  { id: 'cat-dev', name: 'Development', icon: 'Code2' },
  { id: 'cat-servers', name: 'Servers', icon: 'Server' },
  { id: 'cat-gaming', name: 'Gaming', icon: 'Gamepad2' },
  { id: 'cat-other', name: 'Other', icon: 'Folder' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'en',
  startMinimized: false,
  minimizeToTray: true,
  autoLockMinutes: 5,
  clipboardClearSeconds: 30,
  biometricEnabled: false,
  securityNotifications: true,
  breachCheckEnabled: false,
  browserAutofillEnabled: false,
};

export interface VaultMetadataRow {
  id: number;
  version: number;
  kdf: string;
  cipher: string;
  salt_b64: string;
  auth_verifier: string;
  argon2_memory_kib: number;
  argon2_time_cost: number;
  argon2_parallelism: number;
  created_at: string;
  updated_at: string;
}

export interface EncryptedRow {
  id: string;
  encrypted_payload: string;
  category_id: string;
  favorite: number;
  created_at: string;
  updated_at: string;
  last_accessed_at: string | null;
}

export class VaultDatabase {
  private db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.configurePragmas();
    this.runMigrations();
  }

  private configurePragmas(): void {
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA secure_delete = ON;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
  }

  public runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        description TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const applied = new Set<number>(
      (this.db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>).map(
        (r) => r.version
      )
    );

    if (!applied.has(1)) {
      this.inTransaction(() => {
        this.db.exec(`
          CREATE TABLE IF NOT EXISTS vault_metadata (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            version INTEGER NOT NULL,
            kdf TEXT NOT NULL,
            cipher TEXT NOT NULL,
            salt_b64 TEXT NOT NULL,
            auth_verifier TEXT NOT NULL,
            argon2_memory_kib INTEGER NOT NULL,
            argon2_time_cost INTEGER NOT NULL,
            argon2_parallelism INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS categories (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            icon TEXT NOT NULL,
            is_default INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS password_entries (
            id TEXT PRIMARY KEY,
            encrypted_payload TEXT NOT NULL,
            category_id TEXT NOT NULL,
            favorite INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            last_accessed_at TEXT,
            FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE
          );

          CREATE TABLE IF NOT EXISTS secure_notes (
            id TEXT PRIMARY KEY,
            encrypted_payload TEXT NOT NULL,
            category_id TEXT NOT NULL,
            favorite INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            last_accessed_at TEXT,
            FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE
          );

          CREATE TABLE IF NOT EXISTS identities (
            id TEXT PRIMARY KEY,
            encrypted_payload TEXT NOT NULL,
            category_id TEXT NOT NULL,
            favorite INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            last_accessed_at TEXT,
            FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE
          );

          CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS backups_metadata (
            id TEXT PRIMARY KEY,
            file_name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            created_at TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            encrypted INTEGER NOT NULL
          );

          CREATE INDEX IF NOT EXISTS idx_passwords_category ON password_entries(category_id);
          CREATE INDEX IF NOT EXISTS idx_passwords_favorite ON password_entries(favorite);
          CREATE INDEX IF NOT EXISTS idx_notes_category ON secure_notes(category_id);
          CREATE INDEX IF NOT EXISTS idx_identities_category ON identities(category_id);
        `);

        const now = new Date().toISOString();
        const insertCat = this.db.prepare(
          'INSERT OR IGNORE INTO categories (id, name, icon, is_default, created_at) VALUES (?, ?, ?, 1, ?)'
        );
        for (const cat of DEFAULT_CATEGORIES) {
          insertCat.run(cat.id, cat.name, cat.icon, now);
        }

        const insertSetting = this.db.prepare(
          'INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)'
        );
        for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
          insertSetting.run(k, JSON.stringify(v));
        }

        this.db
          .prepare('INSERT INTO schema_migrations (version, description, applied_at) VALUES (?, ?, ?)')
          .run(1, 'Initial FasyVault encrypted schema', now);
      });
    }
  }

  public inTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = fn();
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  public verifyIntegrity(): { ok: boolean; details: string } {
    const row = this.db.prepare('PRAGMA integrity_check;').get() as { integrity_check: string } | undefined;
    const status = row?.integrity_check ?? 'unknown';
    return {
      ok: status.toLowerCase() === 'ok',
      details: status,
    };
  }

  public getVaultMetadata(): VaultMetadataRow | null {
    const row = this.db.prepare('SELECT * FROM vault_metadata WHERE id = 1').get() as
      | VaultMetadataRow
      | undefined;
    return row ?? null;
  }

  public saveVaultMetadata(meta: Omit<VaultMetadataRow, 'id'>): void {
    this.db
      .prepare(
        `INSERT INTO vault_metadata (
          id, version, kdf, cipher, salt_b64, auth_verifier,
          argon2_memory_kib, argon2_time_cost, argon2_parallelism, created_at, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          version = excluded.version,
          kdf = excluded.kdf,
          cipher = excluded.cipher,
          salt_b64 = excluded.salt_b64,
          auth_verifier = excluded.auth_verifier,
          argon2_memory_kib = excluded.argon2_memory_kib,
          argon2_time_cost = excluded.argon2_time_cost,
          argon2_parallelism = excluded.argon2_parallelism,
          updated_at = excluded.updated_at`
      )
      .run(
        meta.version,
        meta.kdf,
        meta.cipher,
        meta.salt_b64,
        meta.auth_verifier,
        meta.argon2_memory_kib,
        meta.argon2_time_cost,
        meta.argon2_parallelism,
        meta.created_at,
        meta.updated_at
      );
  }

  // Categories
  public listCategories(): Category[] {
    const rows = this.db
      .prepare('SELECT id, name, icon, is_default, created_at FROM categories ORDER BY is_default DESC, name ASC')
      .all() as Array<{ id: string; name: string; icon: string; is_default: number; created_at: string }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      icon: r.icon,
      isDefault: r.is_default === 1,
      createdAt: r.created_at,
    }));
  }

  public insertCategory(cat: Category): void {
    this.db
      .prepare('INSERT INTO categories (id, name, icon, is_default, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(cat.id, cat.name, cat.icon, cat.isDefault ? 1 : 0, cat.createdAt);
  }

  public deleteCategory(id: string): void {
    this.inTransaction(() => {
      // Reassign any entries in this category to 'cat-other' before deleting
      this.db.prepare("UPDATE password_entries SET category_id = 'cat-other' WHERE category_id = ?").run(id);
      this.db.prepare("UPDATE secure_notes SET category_id = 'cat-other' WHERE category_id = ?").run(id);
      this.db.prepare("UPDATE identities SET category_id = 'cat-other' WHERE category_id = ?").run(id);
      this.db.prepare('DELETE FROM categories WHERE id = ? AND is_default = 0').run(id);
    });
  }

  // Generic encrypted table helpers
  public listEncryptedRows(table: 'password_entries' | 'secure_notes' | 'identities'): EncryptedRow[] {
    return this.db
      .prepare(
        `SELECT id, encrypted_payload, category_id, favorite, created_at, updated_at, last_accessed_at
         FROM ${table} ORDER BY updated_at DESC`
      )
      .all() as unknown as EncryptedRow[];
  }

  public getEncryptedRow(
    table: 'password_entries' | 'secure_notes' | 'identities',
    id: string
  ): EncryptedRow | null {
    const row = this.db
      .prepare(
        `SELECT id, encrypted_payload, category_id, favorite, created_at, updated_at, last_accessed_at
         FROM ${table} WHERE id = ?`
      )
      .get(id) as EncryptedRow | undefined;
    return row ?? null;
  }

  public upsertEncryptedRow(
    table: 'password_entries' | 'secure_notes' | 'identities',
    row: EncryptedRow
  ): void {
    this.db
      .prepare(
        `INSERT INTO ${table} (id, encrypted_payload, category_id, favorite, created_at, updated_at, last_accessed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           encrypted_payload = excluded.encrypted_payload,
           category_id = excluded.category_id,
           favorite = excluded.favorite,
           updated_at = excluded.updated_at,
           last_accessed_at = excluded.last_accessed_at`
      )
      .run(
        row.id,
        row.encrypted_payload,
        row.category_id,
        row.favorite,
        row.created_at,
        row.updated_at,
        row.last_accessed_at
      );
  }

  public deleteEncryptedRow(table: 'password_entries' | 'secure_notes' | 'identities', id: string): void {
    this.db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
  }

  public updateLastAccessed(
    table: 'password_entries' | 'secure_notes' | 'identities',
    id: string,
    timestamp: string
  ): void {
    this.db.prepare(`UPDATE ${table} SET last_accessed_at = ? WHERE id = ?`).run(timestamp, id);
  }

  // Settings
  public getSettings(): AppSettings {
    const rows = this.db.prepare('SELECT key, value FROM app_settings').all() as Array<{
      key: string;
      value: string;
    }>;
    const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const row of rows) {
      try {
        merged[row.key] = JSON.parse(row.value);
      } catch {
        // ignore malformed setting
      }
    }
    return merged as unknown as AppSettings;
  }

  public updateSettings(partial: Partial<AppSettings>): AppSettings {
    this.inTransaction(() => {
      const stmt = this.db.prepare(
        'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      );
      for (const [k, v] of Object.entries(partial)) {
        if (v !== undefined && k in DEFAULT_SETTINGS) {
          stmt.run(k, JSON.stringify(v));
        }
      }
    });
    return this.getSettings();
  }

  // Backups metadata
  public recordBackup(meta: BackupMetadata): void {
    this.db
      .prepare(
        'INSERT INTO backups_metadata (id, file_name, file_path, created_at, size_bytes, encrypted) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(meta.id, meta.fileName, meta.filePath, meta.createdAt, meta.sizeBytes, meta.encrypted ? 1 : 0);
  }

  public listBackups(): BackupMetadata[] {
    const rows = this.db
      .prepare(
        'SELECT id, file_name, file_path, created_at, size_bytes, encrypted FROM backups_metadata ORDER BY created_at DESC LIMIT 50'
      )
      .all() as Array<{
      id: string;
      file_name: string;
      file_path: string;
      created_at: string;
      size_bytes: number;
      encrypted: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      fileName: r.file_name,
      filePath: r.file_path,
      createdAt: r.created_at,
      sizeBytes: r.size_bytes,
      encrypted: r.encrypted === 1,
    }));
  }

  public close(): void {
    this.db.close();
  }
}
