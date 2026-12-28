import {
  DEFAULT_ARGON2_PARAMS,
  createAuthVerifier,
  decryptJson,
  deriveKeyRing,
  encryptJson,
  generateSalt,
  generateUuid,
  verifyAuthVerifier,
  zeroizeKeyRing,
  type Argon2Params,
  type DerivedKeyRing,
} from '../crypto/cryptoService';
import { checkPasswordBreachKAnonymity } from '../crypto/breachCheck';
import { evaluatePasswordStrength } from '../crypto/generator';
import { VaultDatabase, type EncryptedRow } from '../db/database';
import type {
  AppSettings,
  BackupMetadata,
  Category,
  DashboardSummary,
  HealthEntryIssue,
  IdentityEntry,
  IdentityEntryInput,
  PasswordEntry,
  PasswordEntryInput,
  RecentItem,
  SecurityHealthReport,
  SecureNote,
  SecureNoteInput,
  VaultMetadata,
  VaultStatus,
} from '../../shared/types';

interface EncryptedBackupEnvelope {
  format: 'fasyvault-encrypted-backup';
  version: 1;
  createdAt: string;
  kdf: 'argon2id';
  argon2Params: Argon2Params;
  saltB64: string;
  ciphertext: string;
}

interface BackupPayload {
  categories: Category[];
  passwords: PasswordEntry[];
  notes: SecureNote[];
  identities: IdentityEntry[];
}

export class VaultService {
  private db: VaultDatabase;
  private keyRing: DerivedKeyRing | null = null;
  private onLockListeners: Set<() => void> = new Set();

  constructor(db: VaultDatabase) {
    this.db = db;
  }

  public onLock(listener: () => void): () => void {
    this.onLockListeners.add(listener);
    return () => this.onLockListeners.delete(listener);
  }

  public getStatus(): VaultStatus {
    const meta = this.db.getVaultMetadata();
    if (!meta) return 'uninitialized';
    return this.keyRing ? 'unlocked' : 'locked';
  }

  public getMetadata(): VaultMetadata | null {
    const meta = this.db.getVaultMetadata();
    if (!meta) return null;
    const integrity = this.db.verifyIntegrity();
    return {
      version: meta.version,
      kdf: 'argon2id',
      cipher: 'aes-256-gcm',
      createdAt: meta.created_at,
      updatedAt: meta.updated_at,
      dbPath: this.db.dbPath,
      integrityOk: integrity.ok,
    };
  }

  private requireUnlocked(): DerivedKeyRing {
    if (!this.keyRing) {
      throw new Error('Vault is locked');
    }
    return this.keyRing;
  }

  public async initializeVault(masterPassword: string): Promise<{ ok: boolean; error?: string }> {
    if (this.db.getVaultMetadata()) {
      return { ok: false, error: 'Vault is already initialized.' };
    }
    if (!masterPassword || masterPassword.length < 8) {
      return { ok: false, error: 'Master password must be at least 8 characters long.' };
    }

    const salt = generateSalt();
    const ring = await deriveKeyRing(masterPassword, salt, DEFAULT_ARGON2_PARAMS);
    const verifier = createAuthVerifier(ring.authKey);
    const now = new Date().toISOString();

    this.db.inTransaction(() => {
      this.db.saveVaultMetadata({
        version: 1,
        kdf: 'argon2id',
        cipher: 'aes-256-gcm',
        salt_b64: salt.toString('base64'),
        auth_verifier: verifier,
        argon2_memory_kib: DEFAULT_ARGON2_PARAMS.memoryCostKiB,
        argon2_time_cost: DEFAULT_ARGON2_PARAMS.timeCost,
        argon2_parallelism: DEFAULT_ARGON2_PARAMS.parallelism,
        created_at: now,
        updated_at: now,
      });
    });

    this.keyRing = ring;
    return { ok: true };
  }

  public async unlockVault(masterPassword: string): Promise<{ ok: boolean; error?: string }> {
    const meta = this.db.getVaultMetadata();
    if (!meta) {
      return { ok: false, error: 'Vault is not initialized.' };
    }
    if (!masterPassword) {
      return { ok: false, error: 'Please enter your master password.' };
    }

    const salt = Buffer.from(meta.salt_b64, 'base64');
    const ring = await deriveKeyRing(masterPassword, salt, {
      memoryCostKiB: meta.argon2_memory_kib,
      timeCost: meta.argon2_time_cost,
      parallelism: meta.argon2_parallelism,
      tagLength: 32,
    });

    const valid = verifyAuthVerifier(meta.auth_verifier, ring.authKey);
    if (!valid) {
      zeroizeKeyRing(ring);
      return { ok: false, error: 'Incorrect master password. Authentication failed.' };
    }

    if (this.keyRing) {
      zeroizeKeyRing(this.keyRing);
    }
    this.keyRing = ring;
    return { ok: true };
  }

  public lockVault(): void {
    if (this.keyRing) {
      zeroizeKeyRing(this.keyRing);
      this.keyRing = null;
    }
    for (const listener of this.onLockListeners) {
      try {
        listener();
      } catch {
        // ignore listener errors during lock
      }
    }
  }

  public async changeMasterPassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> {
    const meta = this.db.getVaultMetadata();
    if (!meta) return { ok: false, error: 'Vault is not initialized.' };
    if (!newPassword || newPassword.length < 8) {
      return { ok: false, error: 'New master password must be at least 8 characters long.' };
    }

    const oldSalt = Buffer.from(meta.salt_b64, 'base64');
    const oldRing = await deriveKeyRing(currentPassword, oldSalt, {
      memoryCostKiB: meta.argon2_memory_kib,
      timeCost: meta.argon2_time_cost,
      parallelism: meta.argon2_parallelism,
      tagLength: 32,
    });

    if (!verifyAuthVerifier(meta.auth_verifier, oldRing.authKey)) {
      zeroizeKeyRing(oldRing);
      return { ok: false, error: 'Current master password is incorrect.' };
    }

    const newSalt = generateSalt();
    const newRing = await deriveKeyRing(newPassword, newSalt, DEFAULT_ARGON2_PARAMS);
    const newVerifier = createAuthVerifier(newRing.authKey);
    const now = new Date().toISOString();

    try {
      this.db.inTransaction(() => {
        // Re-encrypt all password entries
        for (const row of this.db.listEncryptedRows('password_entries')) {
          const plain = decryptJson<PasswordEntryInput>(row.encrypted_payload, oldRing.vaultKey, `password:${row.id}`);
          const reEncrypted = encryptJson(plain, newRing.vaultKey, `password:${row.id}`);
          this.db.upsertEncryptedRow('password_entries', { ...row, encrypted_payload: reEncrypted, updated_at: now });
        }

        // Re-encrypt all secure notes
        for (const row of this.db.listEncryptedRows('secure_notes')) {
          const plain = decryptJson<SecureNoteInput>(row.encrypted_payload, oldRing.vaultKey, `note:${row.id}`);
          const reEncrypted = encryptJson(plain, newRing.vaultKey, `note:${row.id}`);
          this.db.upsertEncryptedRow('secure_notes', { ...row, encrypted_payload: reEncrypted, updated_at: now });
        }

        // Re-encrypt all identities
        for (const row of this.db.listEncryptedRows('identities')) {
          const plain = decryptJson<IdentityEntryInput>(row.encrypted_payload, oldRing.vaultKey, `identity:${row.id}`);
          const reEncrypted = encryptJson(plain, newRing.vaultKey, `identity:${row.id}`);
          this.db.upsertEncryptedRow('identities', { ...row, encrypted_payload: reEncrypted, updated_at: now });
        }

        this.db.saveVaultMetadata({
          version: meta.version,
          kdf: 'argon2id',
          cipher: 'aes-256-gcm',
          salt_b64: newSalt.toString('base64'),
          auth_verifier: newVerifier,
          argon2_memory_kib: DEFAULT_ARGON2_PARAMS.memoryCostKiB,
          argon2_time_cost: DEFAULT_ARGON2_PARAMS.timeCost,
          argon2_parallelism: DEFAULT_ARGON2_PARAMS.parallelism,
          created_at: meta.created_at,
          updated_at: now,
        });
      });

      if (this.keyRing) zeroizeKeyRing(this.keyRing);
      this.keyRing = newRing;
      return { ok: true };
    } catch (err) {
      zeroizeKeyRing(newRing);
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to rotate master password.' };
    } finally {
      zeroizeKeyRing(oldRing);
    }
  }

  public verifyIntegrity(): { ok: boolean; details: string } {
    return this.db.verifyIntegrity();
  }

  // --- Password Entries ---

  private decryptPasswordRow(row: EncryptedRow, vaultKey: Buffer): PasswordEntry {
    const payload = decryptJson<PasswordEntryInput>(row.encrypted_payload, vaultKey, `password:${row.id}`);
    return {
      ...payload,
      id: row.id,
      categoryId: row.category_id,
      favorite: row.favorite === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastAccessedAt: row.last_accessed_at,
    };
  }

  public listPasswords(): PasswordEntry[] {
    const { vaultKey } = this.requireUnlocked();
    return this.db.listEncryptedRows('password_entries').map((r) => this.decryptPasswordRow(r, vaultKey));
  }

  public getPassword(id: string): PasswordEntry | null {
    const { vaultKey } = this.requireUnlocked();
    const row = this.db.getEncryptedRow('password_entries', id);
    return row ? this.decryptPasswordRow(row, vaultKey) : null;
  }

  public createPassword(input: PasswordEntryInput): PasswordEntry {
    const { vaultKey } = this.requireUnlocked();
    const id = generateUuid();
    const now = new Date().toISOString();
    const categoryId = input.categoryId || 'cat-other';
    const payload = encryptJson(
      { ...input, categoryId, favorite: Boolean(input.favorite) },
      vaultKey,
      `password:${id}`
    );

    const row: EncryptedRow = {
      id,
      encrypted_payload: payload,
      category_id: categoryId,
      favorite: input.favorite ? 1 : 0,
      created_at: now,
      updated_at: now,
      last_accessed_at: null,
    };
    this.db.upsertEncryptedRow('password_entries', row);
    return this.decryptPasswordRow(row, vaultKey);
  }

  public updatePassword(id: string, input: PasswordEntryInput): PasswordEntry {
    const { vaultKey } = this.requireUnlocked();
    const existing = this.db.getEncryptedRow('password_entries', id);
    if (!existing) throw new Error('Password entry not found');

    const now = new Date().toISOString();
    const categoryId = input.categoryId || 'cat-other';
    const payload = encryptJson(
      { ...input, categoryId, favorite: Boolean(input.favorite) },
      vaultKey,
      `password:${id}`
    );

    const row: EncryptedRow = {
      id,
      encrypted_payload: payload,
      category_id: categoryId,
      favorite: input.favorite ? 1 : 0,
      created_at: existing.created_at,
      updated_at: now,
      last_accessed_at: existing.last_accessed_at,
    };
    this.db.upsertEncryptedRow('password_entries', row);
    return this.decryptPasswordRow(row, vaultKey);
  }

  public deletePassword(id: string): void {
    this.requireUnlocked();
    this.db.deleteEncryptedRow('password_entries', id);
  }

  public duplicatePassword(id: string): PasswordEntry {
    const existing = this.getPassword(id);
    if (!existing) throw new Error('Password entry not found');
    return this.createPassword({
      title: `${existing.title} (Copy)`,
      websiteName: existing.websiteName,
      websiteUrl: existing.websiteUrl,
      username: existing.username,
      email: existing.email,
      password: existing.password,
      categoryId: existing.categoryId,
      tags: [...existing.tags],
      notes: existing.notes,
      favorite: false,
      customFields: existing.customFields.map((f) => ({ ...f, id: generateUuid() })),
    });
  }

  public togglePasswordFavorite(id: string): PasswordEntry {
    const existing = this.getPassword(id);
    if (!existing) throw new Error('Password entry not found');
    return this.updatePassword(id, {
      ...existing,
      favorite: !existing.favorite,
    });
  }

  public markItemAccessed(kind: 'password' | 'note' | 'identity', id: string): void {
    this.requireUnlocked();
    const table =
      kind === 'password' ? 'password_entries' : kind === 'note' ? 'secure_notes' : 'identities';
    this.db.updateLastAccessed(table, id, new Date().toISOString());
  }

  // --- Secure Notes ---

  private decryptNoteRow(row: EncryptedRow, vaultKey: Buffer): SecureNote {
    const payload = decryptJson<SecureNoteInput>(row.encrypted_payload, vaultKey, `note:${row.id}`);
    return {
      ...payload,
      id: row.id,
      categoryId: row.category_id,
      favorite: row.favorite === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastAccessedAt: row.last_accessed_at,
    };
  }

  public listNotes(): SecureNote[] {
    const { vaultKey } = this.requireUnlocked();
    return this.db.listEncryptedRows('secure_notes').map((r) => this.decryptNoteRow(r, vaultKey));
  }

  public createNote(input: SecureNoteInput): SecureNote {
    const { vaultKey } = this.requireUnlocked();
    const id = generateUuid();
    const now = new Date().toISOString();
    const categoryId = input.categoryId || 'cat-other';
    const payload = encryptJson(
      { ...input, categoryId, favorite: Boolean(input.favorite) },
      vaultKey,
      `note:${id}`
    );
    const row: EncryptedRow = {
      id,
      encrypted_payload: payload,
      category_id: categoryId,
      favorite: input.favorite ? 1 : 0,
      created_at: now,
      updated_at: now,
      last_accessed_at: null,
    };
    this.db.upsertEncryptedRow('secure_notes', row);
    return this.decryptNoteRow(row, vaultKey);
  }

  public updateNote(id: string, input: SecureNoteInput): SecureNote {
    const { vaultKey } = this.requireUnlocked();
    const existing = this.db.getEncryptedRow('secure_notes', id);
    if (!existing) throw new Error('Note not found');
    const now = new Date().toISOString();
    const categoryId = input.categoryId || 'cat-other';
    const payload = encryptJson(
      { ...input, categoryId, favorite: Boolean(input.favorite) },
      vaultKey,
      `note:${id}`
    );
    const row: EncryptedRow = {
      id,
      encrypted_payload: payload,
      category_id: categoryId,
      favorite: input.favorite ? 1 : 0,
      created_at: existing.created_at,
      updated_at: now,
      last_accessed_at: existing.last_accessed_at,
    };
    this.db.upsertEncryptedRow('secure_notes', row);
    return this.decryptNoteRow(row, vaultKey);
  }

  public deleteNote(id: string): void {
    this.requireUnlocked();
    this.db.deleteEncryptedRow('secure_notes', id);
  }

  public toggleNoteFavorite(id: string): SecureNote {
    const { vaultKey } = this.requireUnlocked();
    const row = this.db.getEncryptedRow('secure_notes', id);
    if (!row) throw new Error('Note not found');
    const note = this.decryptNoteRow(row, vaultKey);
    return this.updateNote(id, { ...note, favorite: !note.favorite });
  }

  // --- Identities ---

  private decryptIdentityRow(row: EncryptedRow, vaultKey: Buffer): IdentityEntry {
    const payload = decryptJson<IdentityEntryInput>(row.encrypted_payload, vaultKey, `identity:${row.id}`);
    return {
      ...payload,
      id: row.id,
      categoryId: row.category_id,
      favorite: row.favorite === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastAccessedAt: row.last_accessed_at,
    };
  }

  public listIdentities(): IdentityEntry[] {
    const { vaultKey } = this.requireUnlocked();
    return this.db.listEncryptedRows('identities').map((r) => this.decryptIdentityRow(r, vaultKey));
  }

  public createIdentity(input: IdentityEntryInput): IdentityEntry {
    const { vaultKey } = this.requireUnlocked();
    const id = generateUuid();
    const now = new Date().toISOString();
    const categoryId = input.categoryId || 'cat-personal';
    const payload = encryptJson(
      { ...input, categoryId, favorite: Boolean(input.favorite) },
      vaultKey,
      `identity:${id}`
    );
    const row: EncryptedRow = {
      id,
      encrypted_payload: payload,
      category_id: categoryId,
      favorite: input.favorite ? 1 : 0,
      created_at: now,
      updated_at: now,
      last_accessed_at: null,
    };
    this.db.upsertEncryptedRow('identities', row);
    return this.decryptIdentityRow(row, vaultKey);
  }

  public updateIdentity(id: string, input: IdentityEntryInput): IdentityEntry {
    const { vaultKey } = this.requireUnlocked();
    const existing = this.db.getEncryptedRow('identities', id);
    if (!existing) throw new Error('Identity not found');
    const now = new Date().toISOString();
    const categoryId = input.categoryId || 'cat-personal';
    const payload = encryptJson(
      { ...input, categoryId, favorite: Boolean(input.favorite) },
      vaultKey,
      `identity:${id}`
    );
    const row: EncryptedRow = {
      id,
      encrypted_payload: payload,
      category_id: categoryId,
      favorite: input.favorite ? 1 : 0,
      created_at: existing.created_at,
      updated_at: now,
      last_accessed_at: existing.last_accessed_at,
    };
    this.db.upsertEncryptedRow('identities', row);
    return this.decryptIdentityRow(row, vaultKey);
  }

  public deleteIdentity(id: string): void {
    this.requireUnlocked();
    this.db.deleteEncryptedRow('identities', id);
  }

  public toggleIdentityFavorite(id: string): IdentityEntry {
    const { vaultKey } = this.requireUnlocked();
    const row = this.db.getEncryptedRow('identities', id);
    if (!row) throw new Error('Identity not found');
    const identity = this.decryptIdentityRow(row, vaultKey);
    return this.updateIdentity(id, { ...identity, favorite: !identity.favorite });
  }

  // --- Categories ---

  public listCategories(): Category[] {
    return this.db.listCategories();
  }

  public createCategory(name: string, icon = 'Folder'): Category {
    this.requireUnlocked();
    const clean = name.trim();
    if (!clean) throw new Error('Category name cannot be empty');
    const cat: Category = {
      id: `cat-${generateUuid().slice(0, 8)}`,
      name: clean,
      icon,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };
    this.db.insertCategory(cat);
    return cat;
  }

  public deleteCategory(id: string): void {
    this.requireUnlocked();
    this.db.deleteCategory(id);
  }

  // --- Health & Dashboard ---

  public async analyzeSecurityHealth(checkBreaches: boolean): Promise<SecurityHealthReport> {
    const passwords = this.listPasswords();
    if (passwords.length === 0) {
      return {
        overallScore: 100,
        totalPasswords: 0,
        weakCount: 0,
        shortCount: 0,
        reusedCount: 0,
        breachedCount: 0,
        checkedBreaches: checkBreaches,
        recommendations: ['Add your first password to start monitoring vault health.'],
        issues: [],
      };
    }

    const usageCount = new Map<string, number>();
    for (const p of passwords) {
      usageCount.set(p.password, (usageCount.get(p.password) ?? 0) + 1);
    }

    const breachCache = new Map<string, number | null>();
    if (checkBreaches) {
      const uniquePasswords = Array.from(usageCount.keys());
      for (const pw of uniquePasswords) {
        breachCache.set(pw, await checkPasswordBreachKAnonymity(pw));
      }
    }

    let weakCount = 0;
    let shortCount = 0;
    let reusedCount = 0;
    let breachedCount = 0;
    let scoreSum = 0;

    const issues: HealthEntryIssue[] = [];

    for (const entry of passwords) {
      const strength = evaluatePasswordStrength(entry.password);
      const isWeak = strength.score < 55;
      const isShort = entry.password.length < 12;
      const isReused = (usageCount.get(entry.password) ?? 0) > 1;
      const breachCount = checkBreaches ? (breachCache.get(entry.password) ?? null) : null;

      if (isWeak) weakCount++;
      if (isShort) shortCount++;
      if (isReused) reusedCount++;
      if (breachCount !== null && breachCount > 0) breachedCount++;

      let entryScore = strength.score;
      if (isReused) entryScore = Math.max(0, entryScore - 25);
      if (breachCount !== null && breachCount > 0) entryScore = Math.min(entryScore, 10);
      scoreSum += entryScore;

      const reasons: string[] = [];
      if (breachCount !== null && breachCount > 0) {
        reasons.push(`Appeared in ${breachCount.toLocaleString()} known breach records`);
      }
      if (isReused) {
        reasons.push(`Reused across ${usageCount.get(entry.password)} entries`);
      }
      if (isShort) {
        reasons.push(`Short password (${entry.password.length} characters; recommend 12+)`);
      }
      if (isWeak) {
        reasons.push(`Weak strength (${strength.label})`);
      }

      if (reasons.length > 0) {
        issues.push({
          entryId: entry.id,
          title: entry.title,
          websiteName: entry.websiteName,
          username: entry.username || entry.email,
          isWeak,
          isShort,
          isReused,
          breachCount,
          score: entryScore,
          reasons,
        });
      }
    }

    const overallScore = Math.round(scoreSum / passwords.length);
    const recommendations: string[] = [];
    if (breachedCount > 0) {
      recommendations.push(`Immediately rotate ${breachedCount} password(s) found in public breach datasets.`);
    }
    if (reusedCount > 0) {
      recommendations.push(`Replace ${reusedCount} reused password(s) with unique generated credentials.`);
    }
    if (weakCount > 0) {
      recommendations.push(`Strengthen ${weakCount} weak password(s) using the built-in CSPRNG generator.`);
    }
    if (shortCount > 0) {
      recommendations.push(`Increase length of ${shortCount} short password(s) to at least 12–16 characters.`);
    }
    if (recommendations.length === 0) {
      recommendations.push('All stored passwords are strong and unique. Keep automatic locking enabled.');
    }

    return {
      overallScore,
      totalPasswords: passwords.length,
      weakCount,
      shortCount,
      reusedCount,
      breachedCount,
      checkedBreaches: checkBreaches,
      recommendations,
      issues: issues.sort((a, b) => a.score - b.score),
    };
  }

  public async getDashboardSummary(): Promise<DashboardSummary> {
    const passwords = this.listPasswords();
    const notes = this.listNotes();
    const identities = this.listIdentities();
    const health = await this.analyzeSecurityHealth(false);

    const favoritePasswords = passwords.filter((p) => p.favorite);
    const totalFavorites =
      favoritePasswords.length +
      notes.filter((n) => n.favorite).length +
      identities.filter((i) => i.favorite).length;

    const recentPool: RecentItem[] = [];
    for (const p of passwords) {
      if (p.lastAccessedAt) {
        recentPool.push({
          id: p.id,
          kind: 'password',
          title: p.title,
          subtitle: p.websiteName || p.username || p.email,
          lastAccessedAt: p.lastAccessedAt,
        });
      }
    }
    for (const n of notes) {
      if (n.lastAccessedAt) {
        recentPool.push({
          id: n.id,
          kind: 'note',
          title: n.title,
          subtitle: 'Secure Note',
          lastAccessedAt: n.lastAccessedAt,
        });
      }
    }
    for (const i of identities) {
      if (i.lastAccessedAt) {
        recentPool.push({
          id: i.id,
          kind: 'identity',
          title: i.title,
          subtitle: `${i.firstName} ${i.lastName}`.trim() || i.email,
          lastAccessedAt: i.lastAccessedAt,
        });
      }
    }

    recentPool.sort((a, b) => b.lastAccessedAt.localeCompare(a.lastAccessedAt));

    return {
      totalPasswords: passwords.length,
      totalNotes: notes.length,
      totalIdentities: identities.length,
      totalFavorites,
      recentItems: recentPool.slice(0, 8),
      favoritePasswords: favoritePasswords.slice(0, 6),
      health,
    };
  }

  // --- Encrypted Backup & Restore ---

  public async exportEncryptedBackupJson(): Promise<string> {
    const { vaultKey } = this.requireUnlocked();
    const meta = this.db.getVaultMetadata();
    if (!meta) throw new Error('Vault not initialized');

    const payload: BackupPayload = {
      categories: this.listCategories(),
      passwords: this.listPasswords(),
      notes: this.listNotes(),
      identities: this.listIdentities(),
    };

    const envelope: EncryptedBackupEnvelope = {
      format: 'fasyvault-encrypted-backup',
      version: 1,
      createdAt: new Date().toISOString(),
      kdf: 'argon2id',
      argon2Params: {
        memoryCostKiB: meta.argon2_memory_kib,
        timeCost: meta.argon2_time_cost,
        parallelism: meta.argon2_parallelism,
        tagLength: 32,
      },
      saltB64: meta.salt_b64,
      ciphertext: encryptJson(payload, vaultKey, 'fasyvault:backup:v1'),
    };

    return JSON.stringify(envelope, null, 2);
  }

  public async restoreEncryptedBackupJson(
    rawJson: string,
    masterPassword: string
  ): Promise<{ ok: boolean; error?: string }> {
    let envelope: EncryptedBackupEnvelope;
    try {
      envelope = JSON.parse(rawJson) as EncryptedBackupEnvelope;
      if (envelope.format !== 'fasyvault-encrypted-backup' || envelope.version !== 1 || !envelope.ciphertext) {
        return { ok: false, error: 'Invalid or unsupported FasyVault backup file.' };
      }
    } catch {
      return { ok: false, error: 'Backup file is not valid JSON.' };
    }

    const salt = Buffer.from(envelope.saltB64, 'base64');
    const backupRing = await deriveKeyRing(masterPassword, salt, envelope.argon2Params);
    let payload: BackupPayload;
    try {
      payload = decryptJson<BackupPayload>(envelope.ciphertext, backupRing.vaultKey, 'fasyvault:backup:v1');
    } catch {
      zeroizeKeyRing(backupRing);
      return { ok: false, error: 'Failed to decrypt backup. Master password may be incorrect or file tampered.' };
    } finally {
      zeroizeKeyRing(backupRing);
    }

    const activeRing = this.requireUnlocked();
    const now = new Date().toISOString();

    this.db.inTransaction(() => {
      for (const cat of payload.categories ?? []) {
        if (!cat.isDefault) {
          try {
            this.db.insertCategory(cat);
          } catch {
            // category name may already exist
          }
        }
      }

      for (const p of payload.passwords ?? []) {
        const id = p.id || generateUuid();
        const catId = p.categoryId || 'cat-other';
        const enc = encryptJson(
          {
            title: p.title,
            websiteName: p.websiteName,
            websiteUrl: p.websiteUrl,
            username: p.username,
            email: p.email,
            password: p.password,
            categoryId: catId,
            tags: p.tags ?? [],
            notes: p.notes ?? '',
            favorite: Boolean(p.favorite),
            customFields: p.customFields ?? [],
          },
          activeRing.vaultKey,
          `password:${id}`
        );
        this.db.upsertEncryptedRow('password_entries', {
          id,
          encrypted_payload: enc,
          category_id: catId,
          favorite: p.favorite ? 1 : 0,
          created_at: p.createdAt || now,
          updated_at: now,
          last_accessed_at: p.lastAccessedAt ?? null,
        });
      }

      for (const n of payload.notes ?? []) {
        const id = n.id || generateUuid();
        const catId = n.categoryId || 'cat-other';
        const enc = encryptJson(
          {
            title: n.title,
            content: n.content,
            format: n.format || 'plain',
            categoryId: catId,
            tags: n.tags ?? [],
            favorite: Boolean(n.favorite),
          },
          activeRing.vaultKey,
          `note:${id}`
        );
        this.db.upsertEncryptedRow('secure_notes', {
          id,
          encrypted_payload: enc,
          category_id: catId,
          favorite: n.favorite ? 1 : 0,
          created_at: n.createdAt || now,
          updated_at: now,
          last_accessed_at: n.lastAccessedAt ?? null,
        });
      }

      for (const ident of payload.identities ?? []) {
        const id = ident.id || generateUuid();
        const catId = ident.categoryId || 'cat-personal';
        const enc = encryptJson(
          {
            ...ident,
            categoryId: catId,
            favorite: Boolean(ident.favorite),
          },
          activeRing.vaultKey,
          `identity:${id}`
        );
        this.db.upsertEncryptedRow('identities', {
          id,
          encrypted_payload: enc,
          category_id: catId,
          favorite: ident.favorite ? 1 : 0,
          created_at: ident.createdAt || now,
          updated_at: now,
          last_accessed_at: ident.lastAccessedAt ?? null,
        });
      }
    });

    return { ok: true };
  }

  public recordBackup(meta: BackupMetadata): void {
    this.db.recordBackup(meta);
  }

  public listBackups(): BackupMetadata[] {
    return this.db.listBackups();
  }

  public getSettings(): AppSettings {
    return this.db.getSettings();
  }

  public updateSettings(partial: Partial<AppSettings>): AppSettings {
    return this.db.updateSettings(partial);
  }
}
