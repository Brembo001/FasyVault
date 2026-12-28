export type VaultStatus = 'uninitialized' | 'locked' | 'unlocked';

export type ThemeMode = 'dark' | 'light';
export type AppLanguage = 'en' | 'bg';

export type CustomFieldType = 'text' | 'hidden' | 'url';

export interface CustomField {
  id: string;
  label: string;
  value: string;
  type: CustomFieldType;
}

export interface PasswordEntry {
  id: string;
  title: string;
  websiteName: string;
  websiteUrl: string;
  username: string;
  email: string;
  password: string;
  categoryId: string;
  tags: string[];
  notes: string;
  favorite: boolean;
  customFields: CustomField[];
  createdAt: string;
  updatedAt: string;
  lastAccessedAt: string | null;
}

export type PasswordEntryInput = Omit<PasswordEntry, 'id' | 'createdAt' | 'updatedAt' | 'lastAccessedAt'>;

export type NoteFormat = 'plain' | 'rich';

export interface SecureNote {
  id: string;
  title: string;
  content: string;
  format: NoteFormat;
  categoryId: string;
  tags: string[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  lastAccessedAt: string | null;
}

export type SecureNoteInput = Omit<SecureNote, 'id' | 'createdAt' | 'updatedAt' | 'lastAccessedAt'>;

export interface IdentityEntry {
  id: string;
  title: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  company: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  passportNumber: string;
  licenseNumber: string;
  cardHolder: string;
  cardNumber: string;
  cardExpiry: string;
  cardCvv: string;
  notes: string;
  categoryId: string;
  tags: string[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  lastAccessedAt: string | null;
}

export type IdentityEntryInput = Omit<IdentityEntry, 'id' | 'createdAt' | 'updatedAt' | 'lastAccessedAt'>;

export interface Category {
  id: string;
  name: string;
  icon: string;
  isDefault: boolean;
  createdAt: string;
}

export interface AppSettings {
  theme: ThemeMode;
  language: AppLanguage;
  startMinimized: boolean;
  minimizeToTray: boolean;
  autoLockMinutes: number;
  clipboardClearSeconds: number;
  biometricEnabled: boolean;
  securityNotifications: boolean;
  breachCheckEnabled: boolean;
  browserAutofillEnabled: boolean;
}

export interface VaultMetadata {
  version: number;
  kdf: 'argon2id';
  cipher: 'xchacha20-poly1305' | 'aes-256-gcm';
  createdAt: string;
  updatedAt: string;
  dbPath: string;
  integrityOk: boolean;
}

export interface PasswordGeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
  customCharset: string;
  count: number;
}

export interface PassphraseGeneratorOptions {
  wordCount: number;
  separator: '-' | '_' | '.' | ' ';
  capitalize: boolean;
  includeNumber: boolean;
}

export interface PasswordStrengthResult {
  score: number; // 0-100
  label: 'Critical' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  entropyBits: number;
  feedback: string[];
}

export interface HealthEntryIssue {
  entryId: string;
  title: string;
  websiteName: string;
  username: string;
  isWeak: boolean;
  isShort: boolean;
  isReused: boolean;
  breachCount: number | null; // null = not checked
  score: number;
  reasons: string[];
}

export interface SecurityHealthReport {
  overallScore: number;
  totalPasswords: number;
  weakCount: number;
  shortCount: number;
  reusedCount: number;
  breachedCount: number;
  checkedBreaches: boolean;
  recommendations: string[];
  issues: HealthEntryIssue[];
}

export interface RecentItem {
  id: string;
  kind: 'password' | 'note' | 'identity';
  title: string;
  subtitle: string;
  lastAccessedAt: string;
}

export interface DashboardSummary {
  totalPasswords: number;
  totalNotes: number;
  totalIdentities: number;
  totalFavorites: number;
  recentItems: RecentItem[];
  favoritePasswords: PasswordEntry[];
  health: SecurityHealthReport;
}

export interface BackupMetadata {
  id: string;
  fileName: string;
  filePath: string;
  createdAt: string;
  sizeBytes: number;
  encrypted: boolean;
}

export type ImportFormat = 'csv' | 'json' | 'bitwarden_csv' | 'onepassword_csv';

export interface ImportResult {
  importedPasswords: number;
  importedNotes: number;
  importedIdentities: number;
  skippedRows: number;
  errors: string[];
}

export interface BrowserAutofillStatus {
  enabled: boolean;
  supported: boolean;
  protocolVersion: string;
  statusMessage: string;
}

export interface PlatformCapabilities {
  platform: string;
  biometricSupported: boolean;
  biometricReason: string;
  clipboardAutoClearSupported: boolean;
  traySupported: boolean;
}

export interface FasyVaultApi {
  // Vault & Auth
  getVaultStatus: () => Promise<{ status: VaultStatus; metadata: VaultMetadata | null; capabilities: PlatformCapabilities }>;
  initializeVault: (masterPassword: string) => Promise<{ ok: boolean; error?: string }>;
  unlockVault: (masterPassword: string) => Promise<{ ok: boolean; error?: string }>;
  lockVault: () => Promise<{ ok: boolean }>;
  changeMasterPassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  verifyDatabaseIntegrity: () => Promise<{ ok: boolean; details: string }>;

  // Dashboard
  getDashboardSummary: () => Promise<DashboardSummary>;

  // Passwords
  listPasswords: () => Promise<PasswordEntry[]>;
  getPassword: (id: string) => Promise<PasswordEntry | null>;
  createPassword: (input: PasswordEntryInput) => Promise<PasswordEntry>;
  updatePassword: (id: string, input: PasswordEntryInput) => Promise<PasswordEntry>;
  deletePassword: (id: string) => Promise<{ ok: boolean }>;
  duplicatePassword: (id: string) => Promise<PasswordEntry>;
  togglePasswordFavorite: (id: string) => Promise<PasswordEntry>;
  markItemAccessed: (kind: 'password' | 'note' | 'identity', id: string) => Promise<void>;

  // Notes
  listNotes: () => Promise<SecureNote[]>;
  createNote: (input: SecureNoteInput) => Promise<SecureNote>;
  updateNote: (id: string, input: SecureNoteInput) => Promise<SecureNote>;
  deleteNote: (id: string) => Promise<{ ok: boolean }>;
  toggleNoteFavorite: (id: string) => Promise<SecureNote>;

  // Identities
  listIdentities: () => Promise<IdentityEntry[]>;
  createIdentity: (input: IdentityEntryInput) => Promise<IdentityEntry>;
  updateIdentity: (id: string, input: IdentityEntryInput) => Promise<IdentityEntry>;
  deleteIdentity: (id: string) => Promise<{ ok: boolean }>;
  toggleIdentityFavorite: (id: string) => Promise<IdentityEntry>;

  // Categories
  listCategories: () => Promise<Category[]>;
  createCategory: (name: string, icon?: string) => Promise<Category>;
  deleteCategory: (id: string) => Promise<{ ok: boolean }>;

  // Generator & Health
  generatePasswords: (options: PasswordGeneratorOptions) => Promise<string[]>;
  generatePassphrase: (options: PassphraseGeneratorOptions) => Promise<string>;
  evaluatePasswordStrength: (password: string) => Promise<PasswordStrengthResult>;
  analyzeSecurityHealth: (checkBreaches: boolean) => Promise<SecurityHealthReport>;

  // Clipboard & External
  copySensitiveToClipboard: (value: string) => Promise<{ ok: boolean; clearAfterSeconds: number }>;
  openExternalUrl: (url: string) => Promise<{ ok: boolean; error?: string }>;

  // Import / Export / Backups
  selectAndImportFile: (format: ImportFormat) => Promise<{ canceled: boolean; result?: ImportResult; error?: string }>;
  exportEncryptedBackup: () => Promise<{ canceled: boolean; filePath?: string; error?: string }>;
  exportPlaintextCsv: (confirmed: boolean) => Promise<{ canceled: boolean; filePath?: string; error?: string }>;
  listBackups: () => Promise<BackupMetadata[]>;
  restoreEncryptedBackup: (masterPassword: string) => Promise<{ canceled: boolean; ok: boolean; error?: string }>;

  // Settings & System
  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  getBrowserAutofillStatus: () => Promise<BrowserAutofillStatus>;
  onVaultLocked: (callback: () => void) => () => void;
  notifyUserActivity: () => void;
}
