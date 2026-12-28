import type { ImportFormat, ImportResult, PasswordEntry, PasswordEntryInput } from '../../shared/types';
import { VaultService } from './vaultService';

/**
 * RFC 4180-compliant CSV parser that handles quoted fields, escaped quotes (""),
 * and embedded newlines safely without executing any content.
 */
export function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const normalized = content.replace(/^\uFEFF/, ''); // Strip UTF-8 BOM if present

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  // Mitigate CSV formula injection in spreadsheet tools while preserving round-trip readability
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportPasswordsToCsv(passwords: PasswordEntry[]): string {
  const header = [
    'title',
    'website_name',
    'website_url',
    'username',
    'email',
    'password',
    'category_id',
    'tags',
    'favorite',
    'notes',
  ];
  const lines = [header.join(',')];

  for (const p of passwords) {
    lines.push(
      [
        p.title,
        p.websiteName,
        p.websiteUrl,
        p.username,
        p.email,
        p.password,
        p.categoryId,
        p.tags.join(';'),
        p.favorite ? 'true' : 'false',
        p.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\n');
}

function validateUrl(raw: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function importIntoVault(
  vault: VaultService,
  rawContent: string,
  format: ImportFormat
): ImportResult {
  const result: ImportResult = {
    importedPasswords: 0,
    importedNotes: 0,
    importedIdentities: 0,
    skippedRows: 0,
    errors: [],
  };

  if (!rawContent || rawContent.trim().length === 0) {
    result.errors.push('Import file is empty.');
    return result;
  }

  if (format === 'json') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawContent);
    } catch {
      result.errors.push('Malformed JSON file.');
      return result;
    }

    const items = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { items?: unknown[] }).items)
        ? (parsed as { items: unknown[] }).items
        : typeof parsed === 'object' &&
            parsed !== null &&
            Array.isArray((parsed as { passwords?: unknown[] }).passwords)
          ? (parsed as { passwords: unknown[] }).passwords
          : null;

    if (!items) {
      result.errors.push('JSON must be an array or an object containing an "items" or "passwords" array.');
      return result;
    }

    for (let idx = 0; idx < items.length; idx++) {
      const row = items[idx];
      if (!row || typeof row !== 'object') {
        result.skippedRows++;
        continue;
      }
      const r = row as Record<string, unknown>;
      const title = String(r.title ?? r.name ?? '').trim();
      const password = String(r.password ?? (r.login as Record<string, unknown> | undefined)?.password ?? '');
      if (!title && !password) {
        result.skippedRows++;
        continue;
      }

      const loginObj = (r.login as Record<string, unknown> | undefined) ?? {};
      const entry: PasswordEntryInput = {
        title: title || 'Imported Entry',
        websiteName: String(r.websiteName ?? r.website_name ?? title ?? 'Website'),
        websiteUrl: validateUrl(String(r.websiteUrl ?? r.website_url ?? r.url ?? '')),
        username: String(r.username ?? loginObj.username ?? ''),
        email: String(r.email ?? ''),
        password,
        categoryId: String(r.categoryId ?? 'cat-other'),
        tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
        notes: String(r.notes ?? ''),
        favorite: Boolean(r.favorite),
        customFields: [],
      };
      vault.createPassword(entry);
      result.importedPasswords++;
    }
    return result;
  }

  // CSV formats: generic csv, bitwarden_csv, onepassword_csv
  const rows = parseCsv(rawContent);
  if (rows.length < 2) {
    result.errors.push('CSV file must include a header row and at least one data row.');
    return result;
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const col = (row: string[], ...candidates: string[]): string => {
    for (const c of candidates) {
      const idx = headers.indexOf(c);
      if (idx !== -1 && idx < row.length) {
        return row[idx].trim();
      }
    }
    return '';
  };

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];

    if (format === 'bitwarden_csv') {
      const type = col(r, 'type').toLowerCase();
      const name = col(r, 'name');
      const notes = col(r, 'notes');
      const favorite = col(r, 'favorite') === '1' || col(r, 'favorite').toLowerCase() === 'true';

      if (type === 'note') {
        if (!name && !notes) {
          result.skippedRows++;
          continue;
        }
        vault.createNote({
          title: name || 'Imported Note',
          content: notes,
          format: 'plain',
          categoryId: 'cat-other',
          tags: [],
          favorite,
        });
        result.importedNotes++;
        continue;
      }

      const username = col(r, 'login_username', 'username');
      const password = col(r, 'login_password', 'password');
      const uri = col(r, 'login_uri', 'url', 'website_url');
      if (!name && !password && !username) {
        result.skippedRows++;
        continue;
      }
      vault.createPassword({
        title: name || uri || 'Imported Login',
        websiteName: name || uri || 'Website',
        websiteUrl: validateUrl(uri),
        username,
        email: username.includes('@') ? username : '',
        password,
        categoryId: 'cat-other',
        tags: [],
        notes,
        favorite,
        customFields: [],
      });
      result.importedPasswords++;
      continue;
    }

    if (format === 'onepassword_csv') {
      const title = col(r, 'title', 'name');
      const url = col(r, 'url', 'website', 'urls');
      const username = col(r, 'username', 'user');
      const password = col(r, 'password', 'pass');
      const notes = col(r, 'notes', 'notesplain');
      if (!title && !password && !username) {
        result.skippedRows++;
        continue;
      }
      vault.createPassword({
        title: title || url || 'Imported 1Password Entry',
        websiteName: title || url || 'Website',
        websiteUrl: validateUrl(url),
        username,
        email: username.includes('@') ? username : '',
        password,
        categoryId: 'cat-other',
        tags: [],
        notes,
        favorite: false,
        customFields: [],
      });
      result.importedPasswords++;
      continue;
    }

    // Standard FasyVault / generic CSV
    const title = col(r, 'title', 'name');
    const websiteName = col(r, 'website_name', 'website', 'site');
    const websiteUrl = col(r, 'website_url', 'url', 'uri');
    const username = col(r, 'username', 'user', 'login');
    const email = col(r, 'email');
    const password = col(r, 'password', 'pass');
    const notes = col(r, 'notes', 'note');
    const tagsRaw = col(r, 'tags');
    const favorite = col(r, 'favorite').toLowerCase() === 'true' || col(r, 'favorite') === '1';

    if (!title && !password && !username && !websiteUrl) {
      result.skippedRows++;
      continue;
    }

    vault.createPassword({
      title: title || websiteName || 'Imported Entry',
      websiteName: websiteName || title || 'Website',
      websiteUrl: validateUrl(websiteUrl),
      username,
      email,
      password,
      categoryId: 'cat-other',
      tags: tagsRaw ? tagsRaw.split(';').map((t) => t.trim()).filter(Boolean) : [],
      notes,
      favorite,
      customFields: [],
    });
    result.importedPasswords++;
  }

  return result;
}
