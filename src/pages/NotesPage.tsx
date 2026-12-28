import React, { useMemo, useState } from 'react';
import { FileText, Plus, Search, Star, Trash2 } from 'lucide-react';
import { formatRelativeDate } from '@/lib/utils';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';
import type { Category, NoteFormat, SecureNote, SecureNoteInput } from '../../shared/types';

interface NotesPageProps {
  notes: SecureNote[];
  categories: Category[];
  onCreate: (input: SecureNoteInput) => Promise<void>;
  onUpdate: (id: string, input: SecureNoteInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onToggleFavorite: (id: string) => Promise<void>;
}

export function NotesPage({
  notes,
  categories,
  onCreate,
  onUpdate,
  onDelete,
  onToggleFavorite,
}: NotesPageProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [format, setFormat] = useState<NoteFormat>('plain');
  const [categoryId, setCategoryId] = useState('cat-personal');
  const [tagsRaw, setTagsRaw] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [richPreview, setRichPreview] = useState(false);
  const [saving, setSaving] = useState(false);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [notes, search]);

  const startNew = () => {
    setSelectedId(null);
    setIsCreating(true);
    setTitle('');
    setContent('');
    setFormat('rich');
    setCategoryId('cat-personal');
    setTagsRaw('');
    setFavorite(false);
    setRichPreview(false);
  };

  const selectNote = (note: SecureNote) => {
    setIsCreating(false);
    setSelectedId(note.id);
    setTitle(note.title);
    setContent(note.content);
    setFormat(note.format);
    setCategoryId(note.categoryId);
    setTagsRaw(note.tags.join(', '));
    setFavorite(note.favorite);
    setRichPreview(note.format === 'rich');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload: SecureNoteInput = {
        title: title.trim(),
        content,
        format,
        categoryId,
        tags: tagsRaw
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        favorite,
      };
      if (selectedId) {
        await onUpdate(selectedId, payload);
      } else {
        await onCreate(payload);
        setIsCreating(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 h-full flex flex-col gap-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-textPrimary">Encrypted Secure Notes</h1>
          <p className="text-sm text-textSecondary mt-0.5">
            All note contents are encrypted with AES-256-GCM before storage in SQLite.
          </p>
        </div>
        <Button onClick={startNew}>
          <Plus className="h-4 w-4" />
          New Secure Note
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 min-h-0">
        {/* Left List */}
        <div className="lg:col-span-4 flex flex-col gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-textSecondary absolute left-3.5 top-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              className="pl-10"
            />
          </div>

          <div className="flex flex-col gap-2 overflow-y-auto pr-1">
            {filtered.length === 0 ? (
              <Card className="p-6 text-center text-xs text-textSecondary">
                No secure notes found.
              </Card>
            ) : (
              filtered.map((n) => (
                <div
                  key={n.id}
                  onClick={() => selectNote(n)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    selectedId === n.id
                      ? 'bg-accent/15 border-accent/40'
                      : 'bg-card hover:bg-cardHover border-border'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-textPrimary truncate">{n.title}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onToggleFavorite(n.id);
                      }}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          n.favorite ? 'fill-warning text-warning' : 'text-textSecondary'
                        }`}
                      />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge>{catMap.get(n.categoryId) ?? 'Other'}</Badge>
                    <span className="text-[11px] text-textSecondary">
                      {formatRelativeDate(n.updatedAt)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Editor */}
        <Card className="lg:col-span-8 p-6 flex flex-col gap-4">
          {!isCreating && !selectedId ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-12">
              <FileText className="h-10 w-10 text-textSecondary/40" />
              <div className="text-sm font-medium text-textPrimary">
                Select a note or create a new encrypted note
              </div>
              <p className="text-xs text-textSecondary max-w-sm">
                Store recovery keys, Wi-Fi passwords, software licenses, or private documents securely.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSave} className="flex flex-col gap-4 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  className="sm:col-span-2"
                  placeholder="Note title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
                <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Select
                    className="w-36 h-8"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as NoteFormat)}
                  >
                    <option value="plain">Plain Text</option>
                    <option value="rich">Rich Text (Markdown)</option>
                  </Select>
                  {format === 'rich' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRichPreview(!richPreview)}
                    >
                      {richPreview ? 'Edit' : 'Preview'}
                    </Button>
                  )}
                </div>

                <label className="flex items-center gap-2 text-xs text-textSecondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={favorite}
                    onChange={(e) => setFavorite(e.target.checked)}
                    className="accent-accent"
                  />
                  Favorite
                </label>
              </div>

              {format === 'rich' && richPreview ? (
                <div className="flex-1 min-h-[220px] p-4 rounded-xl bg-secondaryBg border border-border overflow-y-auto text-sm text-textPrimary whitespace-pre-wrap leading-relaxed">
                  {content || 'Nothing to preview yet.'}
                </div>
              ) : (
                <Textarea
                  className="flex-1 min-h-[220px] font-mono text-xs leading-relaxed"
                  placeholder="Write encrypted note content..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                />
              )}

              <Input
                placeholder="Tags (comma-separated)"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
              />

              <div className="flex items-center justify-between pt-1">
                {selectedId ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      void onDelete(selectedId);
                      setSelectedId(null);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Note
                  </Button>
                ) : (
                  <div />
                )}
                <Button type="submit" disabled={saving}>
                  {saving ? 'Encrypting...' : 'Save Note'}
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
