import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getApi } from '@/lib/api';
import { Button, Card, Input } from '@/components/ui/primitives';
import type { PasswordStrengthResult, PlatformCapabilities } from '../../shared/types';

interface OnboardingFlowProps {
  onInitialized: () => void;
}

export function OnboardingFlow({ onInitialized }: OnboardingFlowProps) {
  const [step, setStep] = useState<'welcome' | 'create'>('welcome');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [strength, setStrength] = useState<PasswordStrengthResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!password) {
      setStrength(null);
      return;
    }
    let cancelled = false;
    void getApi()
      .evaluatePasswordStrength(password)
      .then((res) => {
        if (!cancelled) setStrength(res);
      });
    return () => {
      cancelled = true;
    };
  }, [password]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Master password must be at least 8 characters long.');
      return;
    }
    if (password !== confirm) {
      setError('Master passwords do not match.');
      return;
    }
    if (!acknowledged) {
      setError('Please confirm that you understand the master password cannot be recovered.');
      return;
    }

    setLoading(true);
    try {
      const res = await getApi().initializeVault(password);
      if (!res.ok) {
        setError(res.error ?? 'Failed to initialize vault.');
      } else {
        setPassword('');
        setConfirm('');
        onInitialized();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected initialization error.');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'welcome') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="max-w-xl w-full p-8 animate-fade-in">
          <div className="flex items-center gap-4 mb-6">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-accent to-accent-secondary flex items-center justify-center shadow-glow">
              <ShieldCheck className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-textPrimary">
                Welcome to FasyVault
              </h1>
              <p className="text-sm text-textSecondary">
                Local-first, zero-knowledge desktop password manager
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-7">
            {[
              {
                icon: Lock,
                title: 'Zero-Knowledge Crypto',
                desc: 'Argon2id key derivation + AES-256-GCM authenticated encryption.',
              },
              {
                icon: KeyRound,
                title: 'Master Password Only',
                desc: 'Your master password is never stored anywhere on disk.',
              },
              {
                icon: Sparkles,
                title: 'Local SQLite Vault',
                desc: 'All secrets stay encrypted inside your local SQLite database.',
              },
              {
                icon: ShieldCheck,
                title: 'Privacy by Design',
                desc: 'No telemetry, no cloud lock-in, optional k-anonymity breach checks.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="p-4 rounded-xl bg-secondaryBg border border-border flex flex-col gap-1.5"
                >
                  <Icon className="h-4 w-4 text-accent" />
                  <div className="text-sm font-semibold text-textPrimary">{item.title}</div>
                  <div className="text-xs text-textSecondary leading-relaxed">{item.desc}</div>
                </div>
              );
            })}
          </div>

          <Button size="lg" className="w-full" onClick={() => setStep('create')}>
            Create Your Master Password
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <Card className="max-w-lg w-full p-8 animate-fade-in">
        <div className="flex items-center gap-3 mb-2">
          <div className="h-10 w-10 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center">
            <KeyRound className="h-5 w-5 text-accent" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-textPrimary">Create Master Password</h1>
            <p className="text-xs text-textSecondary">
              Generates a unique 256-bit salt and initializes your encrypted vault.
            </p>
          </div>
        </div>

        <div className="my-5 p-3.5 rounded-xl bg-warning/10 border border-warning/30 flex gap-3 items-start">
          <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
          <p className="text-xs text-textPrimary leading-relaxed">
            <strong>Important:</strong> FasyVault uses zero-knowledge encryption. Your master
            password is <strong>never stored</strong> and <strong>cannot be recovered</strong> if
            lost. Store a backup in a safe physical location.
          </p>
        </div>

        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          <div>
            <label className="block text-xs font-medium text-textSecondary mb-1.5">
              Master Password
            </label>
            <div className="relative">
              <Input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Use at least 12 characters (passphrase recommended)"
                autoFocus
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                className="absolute right-3 top-2.5 text-textSecondary hover:text-textPrimary"
                aria-label={showPw ? 'Hide password' : 'Show password'}
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {strength && (
              <div className="mt-2">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-textSecondary">Strength: {strength.label}</span>
                  <span className="text-textSecondary">{strength.entropyBits} bits</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-secondaryBg overflow-hidden">
                  <div
                    className="h-full transition-all duration-200 rounded-full"
                    style={{
                      width: `${strength.score}%`,
                      backgroundColor:
                        strength.score >= 70 ? '#35C98A' : strength.score >= 45 ? '#F59E0B' : '#EF5555',
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-textSecondary mb-1.5">
              Confirm Master Password
            </label>
            <Input
              type={showPw ? 'text' : 'password'}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter your master password"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-textSecondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 rounded border-border accent-accent"
            />
            <span>
              I understand that FasyVault cannot recover or reset my master password.
            </span>
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-danger/15 border border-danger/30 text-xs text-danger">
              {error}
            </div>
          )}

          <div className="flex gap-3 mt-1">
            <Button variant="secondary" onClick={() => setStep('welcome')} disabled={loading}>
              Back
            </Button>
            <Button type="submit" className="flex-1" disabled={loading}>
              {loading ? 'Deriving Keys & Initializing...' : 'Initialize Encrypted Vault'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

interface UnlockScreenProps {
  capabilities: PlatformCapabilities | null;
  onUnlocked: () => void;
}

export function UnlockScreen({ capabilities, onUnlocked }: UnlockScreenProps) {
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('Please enter your master password.');
      return;
    }
    setLoading(true);
    try {
      const res = await getApi().unlockVault(password);
      if (!res.ok) {
        setError(res.error ?? 'Failed to unlock vault.');
      } else {
        setPassword('');
        onUnlocked();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unlock failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <Card className="max-w-md w-full p-8 animate-fade-in">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-accent to-accent-secondary flex items-center justify-center shadow-glow mb-4">
            <Lock className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-xl font-bold text-textPrimary">FasyVault is Locked</h1>
          <p className="text-xs text-textSecondary mt-1">
            Enter your master password to derive your vault decryption key.
          </p>
        </div>

        <form onSubmit={handleUnlock} className="flex flex-col gap-4">
          <div className="relative">
            <Input
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Master password"
              autoFocus
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPw(!showPw)}
              className="absolute right-3 top-2.5 text-textSecondary hover:text-textPrimary"
              aria-label={showPw ? 'Hide password' : 'Show password'}
            >
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-danger/15 border border-danger/30 text-xs text-danger">
              {error}
            </div>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? 'Verifying & Decrypting...' : 'Unlock Vault'}
          </Button>

          {capabilities && (
            <div className="mt-2 pt-4 border-t border-border flex items-center gap-2.5 text-xs text-textSecondary">
              <Fingerprint className="h-4 w-4 shrink-0 text-textSecondary/70" />
              <span>
                {capabilities.biometricSupported
                  ? 'Biometric unlock available.'
                  : 'Biometric unlock unavailable on this build — master password required.'}
              </span>
            </div>
          )}
        </form>
      </Card>
    </div>
  );
}
