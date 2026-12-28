import React, { useState } from 'react';
import { Folder, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import type { Category, IdentityEntry, PasswordEntry, SecureNote } from '../../shared/types';

interface CategoriesPageProps {
  categories: Category[];
  passwords: PasswordEntry[];
  notes: SecureNote[];
  identities: IdentityEntry[];
  onCreateCategory: (name: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onOpenCategoryPasswords: (categoryId: string) => void;
}

export function CategoriesPage({
  categories,
  passwords,
  notes,
  identities,
  onCreateCategory,
  onDeleteCategory,
  onOpenCategoryPasswords,
}: CategoriesPageProps) {
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await onCreateCategory(name.trim());
      setName('');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 flex flex-col gap-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-textPrimary">Categories</h1>
        <p className="text-sm text-textSecondary mt-0.5">
          Organize credentials, notes, and identities with default or custom categories.
        </p>
      </div>

      <Card className="p-4 max-w-lg">
        <form onSubmit={handleAdd} className="flex gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Create custom category (e.g. Crypto, Travel)..."
          />
          <Button type="submit" disabled={creating || !name.trim()}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </form>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {categories.map((cat) => {
          const pwCount = passwords.filter((p) => p.categoryId === cat.id).length;
          const noteCount = notes.filter((n) => n.categoryId === cat.id).length;
          const idCount = identities.filter((i) => i.categoryId === cat.id).length;

          return (
            <Card key={cat.id} className="p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpenCategoryPasswords(cat.id)}
                  className="flex items-center gap-3 text-left group"
                >
                  <div className="h-10 w-10 rounded-xl bg-accent/15 text-accent flex items-center justify-center">
                    <Folder className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-textPrimary group-hover:text-accent transition-colors">
                      {cat.name}
                    </div>
                    <div className="text-xs text-textSecondary">
                      {pwCount} passwords · {noteCount} notes · {idCount} IDs
                    </div>
                  </div>
                </button>

                {!cat.isDefault ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-danger"
                    title="Delete custom category"
                    onClick={() => void onDeleteCategory(cat.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                ) : (
                  <Badge>Default</Badge>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
