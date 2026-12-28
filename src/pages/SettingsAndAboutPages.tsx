import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  ExternalLink,
  Globe,
  KeyRound,
  Lock,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { getApi } from '@/lib/api';
import { Badge, Button, Card, Input, Select, Switch } from '@/components/ui/primitives';
import type {
  AppSettings,
  BrowserAutofillStatus,
  PlatformCapabilities,
  VaultMetadata,
} from '../../shared/types';

interface SettingsPageProps {
  settings: AppSettings;
  metadata: VaultMetadata | null;
  capabilities: PlatformCapabilities | null;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

export function SettingsPage({
  settings,
  metadata,
  capabilities,
  onUpdateSettings,
}: SettingsPageProps) {
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwMessage, setPwMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [changingPw, setChangingPw] = useState(false);

  const [integrityMsg, setIntegrityMsg] = useState<string | null>(null);
  const [autofillStatus, setAutofillStatus] = useState<BrowserAutofillStatus | null>(null);

  useEffect(() => {
    void getApi().getBrowserAutofillStatus().then(setAutofillStatus);
  }, []);

  const handleChangeMasterPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);
    if (newPw.length < 8) {
      setPwMessage({ ok: false, text: 'New master password must be at least 8 characters.' });
      return;
    }
    if (newPw !== confirmPw) {
      setPwMessage({ ok: false, text: 'New passwords do not match.' });
      return;
    }
    setChangingPw(true);
    try {
      const res = await getApi().changeMasterPassword(currentPw, newPw);
      if (res.ok) {
        setCurrentPw('');
        setNewPw('');
        setConfirmPw('');
        setPwMessage({
          ok: true,
          text: 'Master password rotated and all vault items re-encrypted successfully.',
        });
      } else {
        setPwMessage({ ok: false, text: res.error ?? 'Failed to change master password.' });
      }
    } finally {
      setChangingPw(false);
    }
  };

  const handleCheckIntegrity = async () => {
    const res = await getApi().verifyDatabaseIntegrity();
    setIntegrityMsg(`SQLite PRAGMA integrity_check: ${res.details}`);
  };

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto flex flex-col gap-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-textPrimary">Settings</h1>
        <p className="text-sm text-textSecondary mt-0.5">
          Configure appearance, auto-lock security, clipboard clearing, and vault storage.
        </p>
      </div>

      {/* General */}
      <Card className="p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-accent" />
          <h2 className="text-base font-semibold text-textPrimary">General</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex items-center justify-between">
            <span className="text-sm text-textPrimary">Theme</span>
            <Select
              className="w-32 h-8"
              value={settings.theme}
              onChange={(e) =>
                void onUpdateSettings({ theme: e.target.value as AppSettings['theme'] })
              }
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </Select>
          </div>

          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex items-center justify-between">
            <span className="text-sm text-textPrimary">Language</span>
            <Select
              className="w-32 h-8"
              value={settings.language}
              onChange={(e) =>
                void onUpdateSettings({ language: e.target.value as AppSettings['language'] })
              }
            >
              <option value="en">English</option>
              <option value="bg">Български</option>
            </Select>
          </div>

          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex items-center justify-between">
            <span className="text-sm text-textPrimary">Minimize to System Tray</span>
            <Switch
              checked={settings.minimizeToTray}
              onCheckedChange={(minimizeToTray) => void onUpdateSettings({ minimizeToTray })}
            />
          </div>

          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex items-center justify-between">
            <span className="text-sm text-textPrimary">Start Minimized</span>
            <Switch
              checked={settings.startMinimized}
              onCheckedChange={(startMinimized) => void onUpdateSettings({ startMinimized })}
            />
          </div>
        </div>
      </Card>

      {/* Security */}
      <Card className="p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-accent" />
          <h2 className="text-base font-semibold text-textPrimary">Security & Locking</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex items-center justify-between">
            <span className="text-sm text-textPrimary">Auto-Lock Timeout</span>
            <Select
              className="w-36 h-8"
              value={settings.autoLockMinutes}
              onChange={(e) =>
                void onUpdateSettings({ autoLockMinutes: Number(e.target.value) })
              }
            >
              <option value={1}>1 minute</option>
              <option value={5}>5 minutes</option>
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={60}>1 hour</option>
              <option value={0}>Never</option>
            </Select>
          </div>

          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex items-center justify-between">
            <span className="text-sm text-textPrimary">Clear Clipboard After</span>
            <Select
              className="w-36 h-8"
              value={settings.clipboardClearSeconds}
              onChange={(e) =>
                void onUpdateSettings({ clipboardClearSeconds: Number(e.target.value) })
              }
            >
              <option value={10}>10 seconds</option>
              <option value={20}>20 seconds</option>
              <option value={30}>30 seconds</option>
              <option value={60}>60 seconds</option>
              <option value={0}>Disabled</option>
            </Select>
          </div>

          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex items-center justify-between">
            <span className="text-sm text-textPrimary">Security Notifications</span>
            <Switch
              checked={settings.securityNotifications}
              onCheckedChange={(securityNotifications) =>
                void onUpdateSettings({ securityNotifications })
              }
            />
          </div>

          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex items-center justify-between">
            <div>
              <div className="text-sm text-textPrimary">Biometric Unlock</div>
              <div className="text-[11px] text-textSecondary">
                {capabilities?.biometricSupported ? 'Supported' : 'Not available on platform'}
              </div>
            </div>
            <Switch
              checked={settings.biometricEnabled}
              disabled={!capabilities?.biometricSupported}
              onCheckedChange={(biometricEnabled) =>
                void onUpdateSettings({ biometricEnabled })
              }
            />
          </div>
        </div>

        {/* Change Master Password */}
        <form
          onSubmit={handleChangeMasterPassword}
          className="mt-2 p-4 rounded-xl bg-secondaryBg border border-border flex flex-col gap-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-textPrimary">
            <KeyRound className="h-4 w-4 text-accent" />
            Change Master Password (Re-encrypts Vault)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              type="password"
              placeholder="Current master password"
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
            />
            <Input
              type="password"
              placeholder="New master password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
            />
            <Input
              type="password"
              placeholder="Confirm new password"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
            />
          </div>
          {pwMessage && (
            <div
              className={`text-xs p-2.5 rounded-lg ${
                pwMessage.ok ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'
              }`}
            >
              {pwMessage.text}
            </div>
          )}
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={changingPw}>
              {changingPw ? 'Re-encrypting Vault...' : 'Update Master Password'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Data & Future Browser Autofill */}
      <Card className="p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-accent" />
          <h2 className="text-base font-semibold text-textPrimary">Database & Architecture</h2>
        </div>

        <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-textSecondary">Encrypted SQLite Database Location</div>
            <div className="text-xs font-mono text-textPrimary truncate mt-0.5">
              {metadata?.dbPath ?? 'Unknown'}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => void handleCheckIntegrity()}>
            Verify DB Integrity
          </Button>
        </div>

        {integrityMsg && (
          <div className="text-xs text-success flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {integrityMsg}
          </div>
        )}

        {autofillStatus && (
          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-textSecondary" />
                <span className="text-sm font-medium text-textPrimary">
                  Browser Extension Autofill
                </span>
                <Badge>Disabled ({autofillStatus.protocolVersion})</Badge>
              </div>
              <p className="text-xs text-textSecondary mt-1">{autofillStatus.statusMessage}</p>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

export function AboutPage({ metadata }: { metadata: VaultMetadata | null }) {
  return (
    <div className="p-6 lg:p-8 max-w-3xl mx-auto flex flex-col gap-6 animate-fade-in">
      <Card className="p-8 flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-accent to-accent-secondary flex items-center justify-center shadow-glow">
            <ShieldCheck className="h-8 w-8 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-textPrimary">FasyVault</h1>
            <p className="text-sm text-textSecondary">
              Version 1.0.0 · MIT License · Local-First Zero-Knowledge Password Manager
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border">
            <div className="text-textSecondary">Key Derivation</div>
            <div className="text-sm font-semibold text-textPrimary mt-0.5">
              Argon2id (64 MiB, t=3, p=4) + HKDF-SHA256
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border">
            <div className="text-textSecondary">Authenticated Encryption</div>
            <div className="text-sm font-semibold text-textPrimary mt-0.5">
              AES-256-GCM (Envelope v{metadata?.version ?? 1})
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-secondaryBg border border-border text-xs text-textSecondary leading-relaxed">
          <strong className="text-textPrimary block mb-1">Privacy Policy & Security Model</strong>
          FasyVault stores all credentials, notes, and identities locally in an encrypted SQLite
          database. Your master password is never stored or transmitted. Network requests occur
          only if you explicitly trigger a k-anonymity breach check (sending only a 5-character
          SHA-1 prefix).
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={() =>
              void getApi().openExternalUrl('https://github.com/Brembo001/FasyVault')
            }
          >
            <ExternalLink className="h-4 w-4" />
            GitHub Repository
          </Button>
        </div>
      </Card>
    </div>
  );
}
