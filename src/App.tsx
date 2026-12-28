import { useCallback, useEffect, useState } from 'react';
import { getApi } from '@/lib/api';
import { OnboardingFlow, UnlockScreen } from '@/components/AuthScreens';
import { Sidebar } from '@/components/Sidebar';
import { DashboardPage } from '@/pages/DashboardPage';
import {
  PasswordDetailsPage,
  PasswordFormPage,
  PasswordsListPage,
} from '@/pages/PasswordsPages';
import { GeneratorPage } from '@/pages/GeneratorPage';
import { NotesPage } from '@/pages/NotesPage';
import { IdentitiesPage } from '@/pages/IdentitiesPage';
import { CategoriesPage } from '@/pages/CategoriesPage';
import { SecurityHealthPage } from '@/pages/SecurityHealthPage';
import { ImportExportPage } from '@/pages/ImportExportPage';
import { AboutPage, SettingsPage } from '@/pages/SettingsAndAboutPages';
import type { AppRoute } from '@/types/navigation';
import type {
  AppSettings,
  Category,
  DashboardSummary,
  IdentityEntry,
  IdentityEntryInput,
  PasswordEntry,
  PasswordEntryInput,
  PlatformCapabilities,
  SecureNote,
  SecureNoteInput,
  VaultMetadata,
  VaultStatus,
} from '../shared/types';

export function App() {
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [metadata, setMetadata] = useState<VaultMetadata | null>(null);
  const [capabilities, setCapabilities] = useState<PlatformCapabilities | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [selectedPassword, setSelectedPassword] = useState<PasswordEntry | null>(null);
  const [editingPassword, setEditingPassword] = useState<PasswordEntry | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [passwords, setPasswords] = useState<PasswordEntry[]>([]);
  const [notes, setNotes] = useState<SecureNote[]>([]);
  const [identities, setIdentities] = useState<IdentityEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  const clearSensitiveState = useCallback(() => {
    setSummary(null);
    setPasswords([]);
    setNotes([]);
    setIdentities([]);
    setSelectedPassword(null);
    setEditingPassword(null);
  }, []);

  const loadVaultData = useCallback(async () => {
    const api = getApi();
    const [sum, pws, nts, ids, cats, st] = await Promise.all([
      api.getDashboardSummary(),
      api.listPasswords(),
      api.listNotes(),
      api.listIdentities(),
      api.listCategories(),
      api.getSettings(),
    ]);
    setSummary(sum);
    setPasswords(pws);
    setNotes(nts);
    setIdentities(ids);
    setCategories(cats);
    setSettings(st);
  }, []);

  const refreshStatus = useCallback(async () => {
    const api = getApi();
    const res = await api.getVaultStatus();
    setStatus(res.status);
    setMetadata(res.metadata);
    setCapabilities(res.capabilities);
    const st = await api.getSettings();
    setSettings(st);
    if (res.status === 'unlocked') {
      await loadVaultData();
    } else {
      clearSensitiveState();
    }
  }, [loadVaultData, clearSensitiveState]);

  useEffect(() => {
    void refreshStatus();
    const unsub = getApi().onVaultLocked(() => {
      setStatus('locked');
      clearSensitiveState();
    });
    return unsub;
  }, [refreshStatus, clearSensitiveState]);

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings?.theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
  }, [settings?.theme]);

  // Notify main process of user activity for auto-lock timer
  useEffect(() => {
    const notify = () => getApi().notifyUserActivity();
    window.addEventListener('keydown', notify);
    window.addEventListener('mousedown', notify);
    return () => {
      window.removeEventListener('keydown', notify);
      window.removeEventListener('mousedown', notify);
    };
  }, []);

  const handleCopy = async (value: string, label: string) => {
    const res = await getApi().copySensitiveToClipboard(value);
    if (res.clearAfterSeconds > 0) {
      showToast(`${label} copied (clears in ${res.clearAfterSeconds}s)`);
    } else {
      showToast(`${label} copied to clipboard`);
    }
  };

  const handleLock = async () => {
    await getApi().lockVault();
    setStatus('locked');
    clearSensitiveState();
  };

  const handleSavePassword = async (input: PasswordEntryInput, existingId?: string) => {
    const api = getApi();
    if (existingId) {
      const updated = await api.updatePassword(existingId, input);
      setSelectedPassword(updated);
      setEditingPassword(null);
      setRoute('password-details');
      showToast('Password updated');
    } else {
      const created = await api.createPassword(input);
      setSelectedPassword(created);
      setRoute('password-details');
      showToast('Password encrypted & saved');
    }
    await loadVaultData();
  };

  if (status === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-sm text-textSecondary">
        Initializing FasyVault...
      </div>
    );
  }

  if (status === 'uninitialized') {
    return <OnboardingFlow onInitialized={() => void refreshStatus()} />;
  }

  if (status === 'locked') {
    return (
      <UnlockScreen capabilities={capabilities} onUnlocked={() => void refreshStatus()} />
    );
  }

  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="flex h-screen bg-background text-textPrimary overflow-hidden">
      <Sidebar
        activeRoute={route}
        onNavigate={(r) => {
          if (r === 'passwords') setCategoryFilter('all');
          setRoute(r);
        }}
        onNewPassword={() => {
          setEditingPassword(null);
          setRoute('add-password');
        }}
        onLockVault={() => void handleLock()}
        counts={{
          passwords: passwords.length,
          favorites: passwords.filter((p) => p.favorite).length,
          notes: notes.length,
          identities: identities.length,
          weakOrReused: (summary?.health.weakCount ?? 0) + (summary?.health.reusedCount ?? 0),
        }}
      />

      <main className="flex-1 overflow-y-auto relative">
        {route === 'dashboard' && (
          <DashboardPage
            summary={summary}
            onNavigate={setRoute}
            onSelectPassword={(entry) => {
              setSelectedPassword(entry);
              setRoute('password-details');
            }}
            onCopy={(v, l) => void handleCopy(v, l)}
          />
        )}

        {(route === 'passwords' || route === 'favorites') && (
          <PasswordsListPage
            passwords={passwords}
            categories={categories}
            favoritesOnly={route === 'favorites'}
            initialCategoryFilter={categoryFilter}
            onSelectEntry={(entry) => {
              setSelectedPassword(entry);
              setRoute('password-details');
            }}
            onAddNew={() => {
              setEditingPassword(null);
              setRoute('add-password');
            }}
            onEditEntry={(entry) => {
              setEditingPassword(entry);
              setRoute('edit-password');
            }}
            onToggleFavorite={(id) => {
              void getApi()
                .togglePasswordFavorite(id)
                .then(() => loadVaultData());
            }}
            onCopy={(v, l) => void handleCopy(v, l)}
          />
        )}

        {route === 'password-details' && selectedPassword && (
          <PasswordDetailsPage
            entry={selectedPassword}
            categoryName={catMap.get(selectedPassword.categoryId) ?? 'Other'}
            onBack={() => setRoute('passwords')}
            onEdit={() => {
              setEditingPassword(selectedPassword);
              setRoute('edit-password');
            }}
            onDuplicate={() => {
              void getApi()
                .duplicatePassword(selectedPassword.id)
                .then(async (dup) => {
                  await loadVaultData();
                  setSelectedPassword(dup);
                  showToast('Entry duplicated');
                });
            }}
            onDelete={() => {
              void getApi()
                .deletePassword(selectedPassword.id)
                .then(async () => {
                  setSelectedPassword(null);
                  setRoute('passwords');
                  await loadVaultData();
                  showToast('Entry deleted');
                });
            }}
            onToggleFavorite={() => {
              void getApi()
                .togglePasswordFavorite(selectedPassword.id)
                .then(async (updated) => {
                  setSelectedPassword(updated);
                  await loadVaultData();
                });
            }}
            onCopy={(v, l) => void handleCopy(v, l)}
          />
        )}

        {(route === 'add-password' || route === 'edit-password') && (
          <PasswordFormPage
            initialEntry={route === 'edit-password' ? editingPassword : null}
            categories={categories}
            onCancel={() =>
              setRoute(editingPassword ? 'password-details' : 'passwords')
            }
            onSave={handleSavePassword}
          />
        )}

        {route === 'generator' && (
          <GeneratorPage onCopy={(v, l) => void handleCopy(v, l)} />
        )}

        {route === 'notes' && (
          <NotesPage
            notes={notes}
            categories={categories}
            onCreate={async (input: SecureNoteInput) => {
              await getApi().createNote(input);
              await loadVaultData();
              showToast('Encrypted note saved');
            }}
            onUpdate={async (id: string, input: SecureNoteInput) => {
              await getApi().updateNote(id, input);
              await loadVaultData();
              showToast('Encrypted note updated');
            }}
            onDelete={async (id: string) => {
              await getApi().deleteNote(id);
              await loadVaultData();
              showToast('Note deleted');
            }}
            onToggleFavorite={async (id: string) => {
              await getApi().toggleNoteFavorite(id);
              await loadVaultData();
            }}
          />
        )}

        {route === 'identities' && (
          <IdentitiesPage
            identities={identities}
            categories={categories}
            onCreate={async (input: IdentityEntryInput) => {
              await getApi().createIdentity(input);
              await loadVaultData();
              showToast('Identity saved');
            }}
            onUpdate={async (id: string, input: IdentityEntryInput) => {
              await getApi().updateIdentity(id, input);
              await loadVaultData();
              showToast('Identity updated');
            }}
            onDelete={async (id: string) => {
              await getApi().deleteIdentity(id);
              await loadVaultData();
              showToast('Identity deleted');
            }}
            onToggleFavorite={async (id: string) => {
              await getApi().toggleIdentityFavorite(id);
              await loadVaultData();
            }}
            onCopy={(v, l) => void handleCopy(v, l)}
          />
        )}

        {route === 'categories' && (
          <CategoriesPage
            categories={categories}
            passwords={passwords}
            notes={notes}
            identities={identities}
            onCreateCategory={async (name) => {
              await getApi().createCategory(name);
              await loadVaultData();
              showToast(`Category "${name}" created`);
            }}
            onDeleteCategory={async (id) => {
              await getApi().deleteCategory(id);
              await loadVaultData();
              showToast('Category deleted');
            }}
            onOpenCategoryPasswords={(catId) => {
              setCategoryFilter(catId);
              setRoute('passwords');
            }}
          />
        )}

        {route === 'security' && (
          <SecurityHealthPage
            onOpenPasswordById={(id) => {
              const found = passwords.find((p) => p.id === id);
              if (found) {
                setSelectedPassword(found);
                setRoute('password-details');
              }
            }}
          />
        )}

        {route === 'import-export' && (
          <ImportExportPage onVaultDataChanged={loadVaultData} />
        )}

        {route === 'settings' && settings && (
          <SettingsPage
            settings={settings}
            metadata={metadata}
            capabilities={capabilities}
            onUpdateSettings={async (partial) => {
              const updated = await getApi().updateSettings(partial);
              setSettings(updated);
              showToast('Settings saved');
            }}
          />
        )}

        {route === 'about' && <AboutPage metadata={metadata} />}

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-card border border-accent/40 shadow-glow text-xs font-medium text-textPrimary animate-fade-in">
            {toast}
          </div>
        )}
      </main>
    </div>
  );
}
export default App;
