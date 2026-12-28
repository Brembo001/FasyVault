import { useEffect, useState } from 'react';
import { Copy, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { getApi } from '@/lib/api';
import { Badge, Button, Card, Input, Select, Switch } from '@/components/ui/primitives';
import type {
  PassphraseGeneratorOptions,
  PasswordGeneratorOptions,
  PasswordStrengthResult,
} from '../../shared/types';

interface GeneratorPageProps {
  onCopy: (value: string, label: string) => void;
}

export function GeneratorPage({ onCopy }: GeneratorPageProps) {
  const [mode, setMode] = useState<'password' | 'passphrase'>('password');
  const [pwOpts, setPwOpts] = useState<PasswordGeneratorOptions>({
    length: 20,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
    excludeAmbiguous: false,
    customCharset: '',
    count: 1,
  });

  const [phraseOpts, setPhraseOpts] = useState<PassphraseGeneratorOptions>({
    wordCount: 5,
    separator: '-',
    capitalize: true,
    includeNumber: true,
  });

  const [generatedList, setGeneratedList] = useState<string[]>([]);
  const [strength, setStrength] = useState<PasswordStrengthResult | null>(null);

  const runGenerate = async () => {
    const api = getApi();
    if (mode === 'password') {
      const list = await api.generatePasswords(pwOpts);
      setGeneratedList(list);
      if (list[0]) {
        setStrength(await api.evaluatePasswordStrength(list[0]));
      }
    } else {
      const phrase = await api.generatePassphrase(phraseOpts);
      setGeneratedList([phrase]);
      setStrength(await api.evaluatePasswordStrength(phrase));
    }
  };

  useEffect(() => {
    void runGenerate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, pwOpts, phraseOpts]);

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto flex flex-col gap-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-textPrimary">Password & Passphrase Generator</h1>
          <p className="text-sm text-textSecondary mt-0.5">
            Powered by Node.js CSPRNG (<code className="text-accent">crypto.randomInt</code>) with zero modulo bias.
          </p>
        </div>

        <div className="flex rounded-xl bg-secondaryBg p-1 border border-border">
          <button
            type="button"
            onClick={() => setMode('password')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              mode === 'password' ? 'bg-accent text-white' : 'text-textSecondary hover:text-textPrimary'
            }`}
          >
            Random Password
          </button>
          <button
            type="button"
            onClick={() => setMode('passphrase')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              mode === 'passphrase' ? 'bg-accent text-white' : 'text-textSecondary hover:text-textPrimary'
            }`}
          >
            Passphrase
          </button>
        </div>
      </div>

      {/* Output Card */}
      <Card className="p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            <span className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
              Generated Output
            </span>
          </div>
          {strength && (
            <Badge
              variant={
                strength.score >= 75 ? 'success' : strength.score >= 50 ? 'warning' : 'danger'
              }
            >
              <ShieldCheck className="h-3 w-3" />
              {strength.label} · {strength.entropyBits} bits
            </Badge>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {generatedList.map((item, idx) => (
            <div
              key={`${idx}-${item}`}
              className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-secondaryBg border border-border"
            >
              <code className="font-mono text-sm sm:text-base text-textPrimary break-all select-all">
                {item}
              </code>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onCopy(item, mode === 'password' ? 'Generated Password' : 'Passphrase')}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <Button onClick={() => void runGenerate()}>
            <RefreshCw className="h-4 w-4" />
            Regenerate
          </Button>
        </div>
      </Card>

      {/* Options */}
      {mode === 'password' ? (
        <Card className="p-6 flex flex-col gap-5">
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="font-medium text-textPrimary">Password Length</span>
              <span className="font-mono font-bold text-accent">{pwOpts.length} chars</span>
            </div>
            <input
              type="range"
              min={8}
              max={128}
              value={pwOpts.length}
              onChange={(e) => setPwOpts({ ...pwOpts, length: Number(e.target.value) })}
              className="w-full accent-accent"
            />
            <div className="flex justify-between text-[11px] text-textSecondary mt-1">
              <span>8</span>
              <span>32</span>
              <span>64</span>
              <span>128</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { key: 'uppercase', label: 'Uppercase (A–Z)' },
              { key: 'lowercase', label: 'Lowercase (a–z)' },
              { key: 'numbers', label: 'Numbers (0–9)' },
              { key: 'symbols', label: 'Symbols (!@#$%^&*)' },
              { key: 'excludeAmbiguous', label: 'Exclude Ambiguous (0, O, I, l, 1)' },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between p-3 rounded-xl bg-secondaryBg border border-border"
              >
                <span className="text-sm text-textPrimary">{item.label}</span>
                <Switch
                  checked={Boolean(pwOpts[item.key as keyof PasswordGeneratorOptions])}
                  onCheckedChange={(checked) =>
                    setPwOpts({ ...pwOpts, [item.key]: checked })
                  }
                  label={item.label}
                />
              </div>
            ))}

            <div className="flex items-center justify-between p-3 rounded-xl bg-secondaryBg border border-border">
              <span className="text-sm text-textPrimary">Batch Count</span>
              <Select
                className="w-24 h-8"
                value={pwOpts.count}
                onChange={(e) => setPwOpts({ ...pwOpts, count: Number(e.target.value) })}
              >
                {[1, 3, 5, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-textSecondary mb-1.5">
              Custom Character Set (optional — added to enabled pools)
            </label>
            <Input
              value={pwOpts.customCharset}
              onChange={(e) => setPwOpts({ ...pwOpts, customCharset: e.target.value })}
              placeholder="e.g. @#$%_-"
            />
          </div>
        </Card>
      ) : (
        <Card className="p-6 flex flex-col gap-5">
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="font-medium text-textPrimary">Word Count</span>
              <span className="font-mono font-bold text-accent">{phraseOpts.wordCount} words</span>
            </div>
            <input
              type="range"
              min={3}
              max={12}
              value={phraseOpts.wordCount}
              onChange={(e) => setPhraseOpts({ ...phraseOpts, wordCount: Number(e.target.value) })}
              className="w-full accent-accent"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-3 rounded-xl bg-secondaryBg border border-border flex flex-col gap-1.5">
              <label className="text-xs text-textSecondary">Separator</label>
              <Select
                value={phraseOpts.separator}
                onChange={(e) =>
                  setPhraseOpts({
                    ...phraseOpts,
                    separator: e.target.value as PassphraseGeneratorOptions['separator'],
                  })
                }
              >
                <option value="-">Hyphen (-)</option>
                <option value="_">Underscore (_)</option>
                <option value=".">Period (.)</option>
                <option value=" ">Space ( )</option>
              </Select>
            </div>

            <div className="p-3 rounded-xl bg-secondaryBg border border-border flex items-center justify-between">
              <span className="text-sm text-textPrimary">Capitalize Words</span>
              <Switch
                checked={phraseOpts.capitalize}
                onCheckedChange={(capitalize) => setPhraseOpts({ ...phraseOpts, capitalize })}
              />
            </div>

            <div className="p-3 rounded-xl bg-secondaryBg border border-border flex items-center justify-between">
              <span className="text-sm text-textPrimary">Include Number</span>
              <Switch
                checked={phraseOpts.includeNumber}
                onCheckedChange={(includeNumber) =>
                  setPhraseOpts({ ...phraseOpts, includeNumber })
                }
              />
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
