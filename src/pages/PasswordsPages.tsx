import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Copy,
  CopyPlus,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { getApi } from '@/lib/api';
import { extractDomain, formatRelativeDate } from '@/lib/utils';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';
import type {
  Category,
  CustomField,
  PasswordEntry,
  PasswordEntryInput,
  PasswordStrengthResult,
} from '../../shared/types';

interface PasswordsListPageProps {
  passwords: PasswordEntry[];
  categories: Category[];
  favoritesOnly?: boolean;
  initialCategoryFilter?: string;
  onSelectEntry: (entry: PasswordEntry) => void;
  onAddNew: () => void;
  onEditEntry: (entry: PasswordEntry) => void;
  onToggleFavorite: (id: string) => void;
  onCopy: (value: string, label: string) => void;
}

export function PasswordsListPage({
  passwords,
  categories,
  favoritesOnly = false,
  initialCategoryFilter = 'all',
  onSelectEntry,
  onAddNew,
  onEditEntry,
  onToggleFavorite,
  onCopy,
}: PasswordsListPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter);
  const [sortBy, setSortBy] = useState<'name' | 'updated' | 'created'>('updated');

  useEffect(() => {
    setCategoryFilter(initialCategoryFilter);
  }, [initialCategoryFilter]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = passwords.filter((p) => {
      if (favoritesOnly && !p.favorite) return false;
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (!q) return true;
      const catName = (catMap.get(p.categoryId) ?? '').toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.websiteName.toLowerCase().includes(q) ||
        p.websiteUrl.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        catName.includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title);
      if (sortBy === 'created') return b.createdAt.localeCompare(a.createdAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [passwords, favoritesOnly, categoryFilter, search, sortBy, catMap]);

  return (
    <div className="p-6 lg:p-8 flex flex-col gap-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-textPrimary">
            {favoritesOnly ? 'Favorite Passwords' : 'Password Vault'}
          </h1>
          <p className="text-sm text-textSecondary mt-0.5">
            {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'} encrypted in vault
          </p>
        </div>
        <Button onClick={onAddNew}>
          <Plus className="h-4 w-4" />
          Add Password
        </Button>
      </div>

      {/* Search & Filter Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="relative md:col-span-6">
          <Search className="h-4 w-4 text-textSecondary absolute left-3.5 top-3" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, website, username, email, category, or tags..."
            className="pl-10"
          />
        </div>
        <div className="md:col-span-3">
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="md:col-span-3">
          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'updated' | 'created')}
          >
            <option value="updated">Sort: Last Modified</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="created">Sort: Created Date</option>
          </Select>
        </div>
      </div>

      {/* Entries List */}
      {filtered.length === 0 ? (
        <Card className="p-10 text-center flex flex-col items-center gap-3">
          <KeyRound className="h-10 w-10 text-textSecondary/50" />
          <div className="text-sm font-medium text-textPrimary">No matching passwords found</div>
          <p className="text-xs text-textSecondary max-w-md">
            {passwords.length === 0
              ? 'Your vault is empty. Click "Add Password" to store your first encrypted credential.'
              : 'Try adjusting your search query or category filter.'}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-2.5">
          {filtered.map((entry) => (
            <Card
              key={entry.id}
              className="p-4 hover:bg-cardHover transition-colors flex flex-wrap items-center justify-between gap-4"
            >
              <button
                type="button"
                onClick={() => onSelectEntry(entry)}
                className="flex items-center gap-3.5 text-left min-w-0 flex-1"
              >
                <div className="h-10 w-10 rounded-xl bg-accent/15 border border-accent/25 flex items-center justify-center shrink-0">
                  <Globe className="h-5 w-5 text-accent" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-textPrimary truncate">
                      {entry.title}
                    </span>
                    <Badge>{catMap.get(entry.categoryId) ?? 'Other'}</Badge>
                    {entry.tags.slice(0, 2).map((t) => (
                      <Badge key={t} variant="accent">
                        #{t}
                      </Badge>
                    ))}
                  </div>
                  <div className="text-xs text-textSecondary truncate mt-0.5">
                    {entry.username || entry.email || extractDomain(entry.websiteUrl) || 'No username'}
                    {entry.websiteUrl ? ` · ${extractDomain(entry.websiteUrl)}` : ''}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="icon"
                  title={entry.favorite ? 'Remove favorite' : 'Mark favorite'}
                  onClick={() => onToggleFavorite(entry.id)}
                >
                  <Star
                    className={`h-4 w-4 ${
                      entry.favorite ? 'fill-warning text-warning' : 'text-textSecondary'
                    }`}
                  />
                </Button>
                {(entry.username || entry.email) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onCopy(entry.username || entry.email, 'Username')}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    User
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onCopy(entry.password, 'Password')}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Pass
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Edit"
                  onClick={() => onEditEntry(entry)}
                >
                  <Edit3 className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

interface PasswordDetailsPageProps {
  entry: PasswordEntry;
  categoryName: string;
  onBack: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
  onCopy: (value: string, label: string) => void;
}

export function PasswordDetailsPage({
  entry,
  categoryName,
  onBack,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleFavorite,
  onCopy,
}: PasswordDetailsPageProps) {
  const [revealPw, setRevealPw] = useState(false);
  const [revealedCustom, setRevealedCustom] = useState<Record<string, boolean>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [strength, setStrength] = useState<PasswordStrengthResult | null>(null);

  useEffect(() => {
    void getApi().markItemAccessed('password', entry.id);
    void getApi().evaluatePasswordStrength(entry.password).then(setStrength);
  }, [entry.id, entry.password]);

  return (
    <div className="p-6 lg:p-8 max-w-3xl mx-auto flex flex-col gap-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back to Vault
        </Button>

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={onToggleFavorite} title="Toggle favorite">
            <Star
              className={`h-4 w-4 ${
                entry.favorite ? 'fill-warning text-warning' : 'text-textSecondary'
              }`}
            />
          </Button>
          <Button variant="secondary" size="sm" onClick={onDuplicate}>
            <CopyPlus className="h-4 w-4" />
            Duplicate
          </Button>
          <Button variant="secondary" size="sm" onClick={onEdit}>
            <Edit3 className="h-4 w-4" />
            Edit
          </Button>
          {confirmDelete ? (
            <Button variant="danger" size="sm" onClick={onDelete}>
              Confirm Delete
            </Button>
          ) : (
            <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          )}
        </div>
      </div>

      <Card className="p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-accent/15 border border-accent/25 flex items-center justify-center">
              <Globe className="h-6 w-6 text-accent" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-textPrimary">{entry.title}</h1>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <Badge variant="accent">{categoryName}</Badge>
                {entry.tags.map((t) => (
                  <Badge key={t}>#{t}</Badge>
                ))}
              </div>
            </div>
          </div>

          {entry.websiteUrl && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void getApi().openExternalUrl(entry.websiteUrl)}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Website
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4">
          {[
            { label: 'Website Name', value: entry.websiteName },
            { label: 'Website URL', value: entry.websiteUrl },
            { label: 'Username', value: entry.username },
            { label: 'Email', value: entry.email },
          ]
            .filter((f) => f.value)
            .map((field) => (
              <div
                key={field.label}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-secondaryBg border border-border"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-textSecondary">{field.label}</div>
                  <div className="text-sm text-textPrimary truncate mt-0.5">{field.value}</div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onCopy(field.value, field.label)}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </Button>
              </div>
            ))}

          {/* Password Field */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-secondaryBg border border-border">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-textSecondary">Password</span>
                {strength && (
                  <Badge
                    variant={
                      strength.score >= 75
                        ? 'success'
                        : strength.score >= 50
                          ? 'warning'
                          : 'danger'
                    }
                  >
                    {strength.label} ({strength.entropyBits} bits)
                  </Badge>
                )}
              </div>
              <div className="font-mono text-sm text-textPrimary mt-1 break-all">
                {revealPw ? entry.password : '••••••••••••••••••••'}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setRevealPw(!revealPw)}
                title={revealPw ? 'Hide password' : 'Reveal password'}
              >
                {revealPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onCopy(entry.password, 'Password')}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
          </div>
        </div>

        {/* Custom Fields */}
        {entry.customFields.length > 0 && (
          <div className="flex flex-col gap-2 pt-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
              Custom Fields
            </div>
            {entry.customFields.map((cf) => {
              const isHidden = cf.type === 'hidden' && !revealedCustom[cf.id];
              return (
                <div
                  key={cf.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-secondaryBg border border-border"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-textSecondary">{cf.label}</div>
                    <div className="text-sm text-textPrimary font-mono truncate">
                      {isHidden ? '••••••••••••' : cf.value}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {cf.type === 'hidden' && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setRevealedCustom((prev) => ({ ...prev, [cf.id]: !prev[cf.id] }))
                        }
                      >
                        {revealedCustom[cf.id] ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onCopy(cf.value, cf.label)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {entry.notes && (
          <div className="p-3.5 rounded-xl bg-secondaryBg border border-border">
            <div className="text-[11px] font-medium text-textSecondary mb-1">Notes</div>
            <div className="text-sm text-textPrimary whitespace-pre-wrap">{entry.notes}</div>
          </div>
        )}

        <div className="flex justify-between text-xs text-textSecondary pt-2 border-t border-border">
          <span>Created: {formatRelativeDate(entry.createdAt)}</span>
          <span>Last modified: {formatRelativeDate(entry.updatedAt)}</span>
        </div>
      </Card>
    </div>
  );
}

interface PasswordFormPageProps {
  initialEntry?: PasswordEntry | null;
  categories: Category[];
  onCancel: () => void;
  onSave: (input: PasswordEntryInput, existingId?: string) => Promise<void>;
}

export function PasswordFormPage({
  initialEntry,
  categories,
  onCancel,
  onSave,
}: PasswordFormPageProps) {
  const [title, setTitle] = useState(initialEntry?.title ?? '');
  const [websiteName, setWebsiteName] = useState(initialEntry?.websiteName ?? '');
  const [websiteUrl, setWebsiteUrl] = useState(initialEntry?.websiteUrl ?? '');
  const [username, setUsername] = useState(initialEntry?.username ?? '');
  const [email, setEmail] = useState(initialEntry?.email ?? '');
  const [password, setPassword] = useState(initialEntry?.password ?? '');
  const [showPw, setShowPw] = useState(false);
  const [categoryId, setCategoryId] = useState(initialEntry?.categoryId ?? 'cat-personal');
  const [tagsRaw, setTagsRaw] = useState(initialEntry?.tags.join(', ') ?? '');
  const [notes, setNotes] = useState(initialEntry?.notes ?? '');
  const [favorite, setFavorite] = useState(initialEntry?.favorite ?? false);
  const [customFields, setCustomFields] = useState<CustomField[]>(
    initialEntry?.customFields ?? []
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerateInline = async () => {
    const [pw] = await getApi().generatePasswords({
      length: 20,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
      excludeAmbiguous: false,
      customCharset: '',
      count: 1,
    });
    if (pw) {
      setPassword(pw);
      setShowPw(true);
    }
  };

  const addCustomField = () => {
    setCustomFields([
      ...customFields,
      { id: crypto.randomUUID(), label: '', value: '', type: 'text' },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          websiteName: websiteName.trim() || title.trim(),
          websiteUrl: websiteUrl.trim(),
          username: username.trim(),
          email: email.trim(),
          password,
          categoryId,
          tags: tagsRaw
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          notes,
          favorite,
          customFields: customFields.filter((f) => f.label.trim() || f.value.trim()),
        },
        initialEntry?.id
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 max-w-3xl mx-auto flex flex-col gap-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={onCancel}>
          <ArrowLeft className="h-4 w-4" />
          Cancel
        </Button>
        <h1 className="text-xl font-bold text-textPrimary">
          {initialEntry ? 'Edit Password Entry' : 'Add Password Entry'}
        </h1>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-textSecondary mb-1.5">
                Custom Title *
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. GitHub Personal"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-textSecondary mb-1.5">
                Category
              </label>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-textSecondary mb-1.5">
                Website Name
              </label>
              <Input
                value={websiteName}
                onChange={(e) => setWebsiteName(e.target.value)}
                placeholder="GitHub"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-textSecondary mb-1.5">
                Website URL
              </label>
              <Input
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://github.com"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-textSecondary mb-1.5">
                Username
              </label>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-textSecondary mb-1.5">
                Email
              </label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-textSecondary">Password *</label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleGenerateInline()}
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                Generate Strong Password
              </Button>
            </div>
            <div className="relative">
              <Input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter or generate password"
                className="pr-10 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                className="absolute right-3 top-2.5 text-textSecondary hover:text-textPrimary"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-medium text-textSecondary mb-1.5">
                Tags (comma-separated)
              </label>
              <Input
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="2fa, ssh, dev"
              />
            </div>
            <label className="flex items-center gap-2.5 text-sm text-textPrimary cursor-pointer pt-5">
              <input
                type="checkbox"
                checked={favorite}
                onChange={(e) => setFavorite(e.target.checked)}
                className="rounded accent-accent"
              />
              Mark as favorite
            </label>
          </div>

          {/* Custom Fields */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-textSecondary">Custom Fields</span>
              <Button type="button" variant="outline" size="sm" onClick={addCustomField}>
                <Plus className="h-3.5 w-3.5" />
                Add Field
              </Button>
            </div>
            {customFields.map((cf, idx) => (
              <div key={cf.id} className="grid grid-cols-12 gap-2 items-center">
                <Input
                  className="col-span-4"
                  placeholder="Label"
                  value={cf.label}
                  onChange={(e) => {
                    const next = [...customFields];
                    next[idx] = { ...cf, label: e.target.value };
                    setCustomFields(next);
                  }}
                />
                <Input
                  className="col-span-5"
                  placeholder="Value"
                  type={cf.type === 'hidden' ? 'password' : 'text'}
                  value={cf.value}
                  onChange={(e) => {
                    const next = [...customFields];
                    next[idx] = { ...cf, value: e.target.value };
                    setCustomFields(next);
                  }}
                />
                <Select
                  className="col-span-2"
                  value={cf.type}
                  onChange={(e) => {
                    const next = [...customFields];
                    next[idx] = { ...cf, type: e.target.value as CustomField['type'] };
                    setCustomFields(next);
                  }}
                >
                  <option value="text">Text</option>
                  <option value="hidden">Hidden</option>
                  <option value="url">URL</option>
                </Select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="col-span-1 text-danger"
                  onClick={() => setCustomFields(customFields.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-textSecondary mb-1.5">Notes</label>
            <Textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Recovery codes, security questions, or other encrypted notes..."
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-danger/15 border border-danger/30 text-xs text-danger">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={onCancel} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Encrypting & Saving...' : 'Save Encrypted Entry'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
