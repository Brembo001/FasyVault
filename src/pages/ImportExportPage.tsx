import { useEffect, useState } from 'react';
import { AlertTriangle, Download, FileSpreadsheet, FileUp, ShieldCheck } from 'lucide-react';
import { getApi } from '@/lib/api';
import { formatBytes, formatRelativeDate } from '@/lib/utils';
import { Badge, Button, Card, Input, Select } from '@/components/ui/primitives';
import type { BackupMetadata, ImportFormat, ImportResult } from '../../shared/types';

interface ImportExportPageProps {
  onVaultDataChanged: () => Promise<void>;
}

export function ImportExportPage({ onVaultDataChanged }: ImportExportPageProps) {
  const [importFormat, setImportFormat] = useState<ImportFormat>('bitwarden_csv');
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [backups, setBackups] = useState<BackupMetadata[]>([]);
  const [restorePassword, setRestorePassword] = useState('');
  const [showCsvWarning, setShowCsvWarning] = useState(false);

  const loadBackups = async () => {
    setBackups(await getApi().listBackups());
  };

  useEffect(() => {
    void loadBackups();
  }, []);

  const handleImport = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setImportResult(null);
    const res = await getApi().selectAndImportFile(importFormat);
    if (res.canceled) return;
    if (res.error) {
      setErrorMessage(res.error);
      return;
    }
    if (res.result) {
      setImportResult(res.result);
      await onVaultDataChanged();
    }
  };

  const handleEncryptedBackup = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    const res = await getApi().exportEncryptedBackup();
    if (res.canceled) return;
    if (res.error) {
      setErrorMessage(res.error);
      return;
    }
    setStatusMessage(`Encrypted backup saved to ${res.filePath}`);
    await loadBackups();
  };

  const handleRestoreBackup = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!restorePassword) {
      setErrorMessage('Enter the master password that encrypted the backup file.');
      return;
    }
    const res = await getApi().restoreEncryptedBackup(restorePassword);
    setRestorePassword('');
    if (res.canceled) return;
    if (!res.ok) {
      setErrorMessage(res.error ?? 'Restore failed.');
      return;
    }
    setStatusMessage('Encrypted backup restored and merged into your vault.');
    await onVaultDataChanged();
  };

  const handlePlaintextCsvExport = async () => {
    setShowCsvWarning(false);
    setErrorMessage(null);
    setStatusMessage(null);
    const res = await getApi().exportPlaintextCsv(true);
    if (res.canceled) return;
    if (res.error) {
      setErrorMessage(res.error);
      return;
    }
    setStatusMessage(`Unencrypted CSV exported to ${res.filePath}. Remember to delete it after use.`);
  };

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto flex flex-col gap-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-textPrimary">Import, Export & Backups</h1>
        <p className="text-sm text-textSecondary mt-0.5">
          Safely migrate credentials or create Argon2id + AES-256-GCM encrypted backups.
        </p>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-success/15 border border-success/30 text-xs text-success">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-danger/15 border border-danger/30 text-xs text-danger">
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Import */}
        <Card className="p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <FileUp className="h-5 w-5 text-accent" />
            <h2 className="text-base font-semibold text-textPrimary">Import Vault Data</h2>
          </div>
          <p className="text-xs text-textSecondary">
            Imported files are validated and parsed strictly as data—never executed.
          </p>

          <div>
            <label className="block text-xs font-medium text-textSecondary mb-1.5">
              Source Format
            </label>
            <Select
              value={importFormat}
              onChange={(e) => setImportFormat(e.target.value as ImportFormat)}
            >
              <option value="bitwarden_csv">Bitwarden CSV</option>
              <option value="onepassword_csv">1Password CSV</option>
              <option value="csv">Standard CSV</option>
              <option value="json">JSON</option>
            </Select>
          </div>

          <Button onClick={() => void handleImport()}>Select File & Import</Button>

          {importResult && (
            <div className="p-3 rounded-xl bg-secondaryBg border border-border text-xs flex flex-col gap-1">
              <div className="font-semibold text-textPrimary">Import Summary</div>
              <div className="text-textSecondary">
                Passwords: {importResult.importedPasswords} · Notes: {importResult.importedNotes} ·
                Skipped: {importResult.skippedRows}
              </div>
              {importResult.errors.map((err, i) => (
                <div key={i} className="text-danger">
                  {err}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Export */}
        <Card className="p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-success" />
            <h2 className="text-base font-semibold text-textPrimary">Export & Backup</h2>
          </div>

          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-textPrimary">Encrypted Backup</span>
              <Badge variant="success">Recommended</Badge>
            </div>
            <p className="text-xs text-textSecondary">
              Exports all passwords, notes, identities, and custom categories in an authenticated{' '}
              <code>.fvbak</code> envelope.
            </p>
            <Button onClick={() => void handleEncryptedBackup()}>
              <ShieldCheck className="h-4 w-4" />
              Export Encrypted Backup
            </Button>
          </div>

          <div className="p-3.5 rounded-xl bg-danger/5 border border-danger/25 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-danger">Unencrypted CSV Export</span>
              <Badge variant="danger">Plaintext</Badge>
            </div>
            <p className="text-xs text-textSecondary">
              Writes your passwords in plaintext to disk. Anyone with file access can read them.
            </p>
            {!showCsvWarning ? (
              <Button variant="danger" size="sm" onClick={() => setShowCsvWarning(true)}>
                <FileSpreadsheet className="h-4 w-4" />
                Export Unencrypted CSV...
              </Button>
            ) : (
              <div className="p-3 rounded-xl bg-secondaryBg border border-danger/40 flex flex-col gap-2">
                <div className="flex items-start gap-2 text-xs text-danger">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Confirm: This file will contain all passwords in plaintext. Continue?
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowCsvWarning(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => void handlePlaintextCsvExport()}
                  >
                    Yes, Export Plaintext CSV
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Restore Backup */}
      <Card className="p-5 flex flex-col gap-3">
        <h2 className="text-base font-semibold text-textPrimary">Restore Encrypted Backup</h2>
        <div className="flex flex-wrap gap-3 items-center">
          <Input
            type="password"
            value={restorePassword}
            onChange={(e) => setRestorePassword(e.target.value)}
            placeholder="Master password for backup file"
            className="max-w-sm"
          />
          <Button variant="secondary" onClick={() => void handleRestoreBackup()}>
            Select .fvbak & Restore
          </Button>
        </div>

        {backups.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
              Recent Encrypted Backups
            </div>
            {backups.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-secondaryBg border border-border"
              >
                <span className="font-mono text-textPrimary truncate">{b.fileName}</span>
                <span className="text-textSecondary">
                  {formatBytes(b.sizeBytes)} · {formatRelativeDate(b.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
