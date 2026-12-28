import { describe, expect, it } from 'vitest';
import { VaultDatabase } from '../electron/db/database';
import { exportPasswordsToCsv, importIntoVault, parseCsv } from '../electron/vault/importExport';
import { VaultService } from '../electron/vault/vaultService';

describe('Import & Export Security and Parsing', () => {
  it('parses RFC 4180 CSV with quotes and newlines safely', () => {
    const rows = parseCsv('title,username,password,notes\n"My, Bank",alice,"p""ass","line1\nline2"');
    expect(rows).toHaveLength(2);
    expect(rows[1][0]).toBe('My, Bank');
    expect(rows[1][2]).toBe('p"ass');
    expect(rows[1][3]).toBe('line1\nline2');
  });

  it('imports Bitwarden CSV, JSON, and rejects malformed files cleanly', async () => {
    const db = new VaultDatabase(':memory:');
    const vault = new VaultService(db);
    await vault.initializeVault('ImportTestMaster!1');

    const badJson = importIntoVault(vault, '{not valid json', 'json');
    expect(badJson.errors.length).toBeGreaterThan(0);
    expect(badJson.importedPasswords).toBe(0);

    const bwCsv = [
      'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp',
      'Work,1,login,GitHub,Work account,,,https://github.com,brembo,SuperPass!123,',
      ',0,note,SSH Key Note,-----BEGIN OPENSSH-----,,,,,,',
    ].join('\n');

    const res = importIntoVault(vault, bwCsv, 'bitwarden_csv');
    expect(res.importedPasswords).toBe(1);
    expect(res.importedNotes).toBe(1);
    expect(vault.listPasswords()[0].favorite).toBe(true);

    const exportedCsv = exportPasswordsToCsv(vault.listPasswords());
    expect(exportedCsv).toContain('GitHub');
    expect(exportedCsv).toContain('SuperPass!123');

    db.close();
  });
});
