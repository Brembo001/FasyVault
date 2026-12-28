import React, { useMemo, useState } from 'react';
import { Copy, CreditCard, Eye, EyeOff, Plus, Search, Star, Trash2, UserSquare2 } from 'lucide-react';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';
import type { Category, IdentityEntry, IdentityEntryInput } from '../../shared/types';

interface IdentitiesPageProps {
  identities: IdentityEntry[];
  categories: Category[];
  onCreate: (input: IdentityEntryInput) => Promise<void>;
  onUpdate: (id: string, input: IdentityEntryInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onToggleFavorite: (id: string) => Promise<void>;
  onCopy: (value: string, label: string) => void;
}

const EMPTY_FORM: IdentityEntryInput = {
  title: '',
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  company: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
  passportNumber: '',
  licenseNumber: '',
  cardHolder: '',
  cardNumber: '',
  cardExpiry: '',
  cardCvv: '',
  notes: '',
  categoryId: 'cat-personal',
  tags: [],
  favorite: false,
};

export function IdentitiesPage({
  identities,
  categories,
  onCreate,
  onUpdate,
  onDelete,
  onToggleFavorite,
  onCopy,
}: IdentitiesPageProps) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<IdentityEntryInput>(EMPTY_FORM);
  const [revealSensitive, setRevealSensitive] = useState(false);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return identities;
    return identities.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        `${i.firstName} ${i.lastName}`.toLowerCase().includes(q) ||
        i.email.toLowerCase().includes(q) ||
        i.company.toLowerCase().includes(q)
    );
  }, [identities, search]);

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setIsFormOpen(true);
  };

  const openEdit = (item: IdentityEntry) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      firstName: item.firstName,
      lastName: item.lastName,
      email: item.email,
      phone: item.phone,
      company: item.company,
      addressLine1: item.addressLine1,
      addressLine2: item.addressLine2,
      city: item.city,
      state: item.state,
      postalCode: item.postalCode,
      country: item.country,
      passportNumber: item.passportNumber,
      licenseNumber: item.licenseNumber,
      cardHolder: item.cardHolder,
      cardNumber: item.cardNumber,
      cardExpiry: item.cardExpiry,
      cardCvv: item.cardCvv,
      notes: item.notes,
      categoryId: item.categoryId,
      tags: item.tags,
      favorite: item.favorite,
    });
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        await onUpdate(editingId, form);
      } else {
        await onCreate(form);
      }
      setIsFormOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const maskCard = (num: string) => {
    if (!num) return '';
    if (revealSensitive) return num;
    const clean = num.replace(/\s+/g, '');
    return clean.length > 4 ? `•••• •••• •••• ${clean.slice(-4)}` : '••••';
  };

  return (
    <div className="p-6 lg:p-8 flex flex-col gap-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-textPrimary">Identities & Payment Cards</h1>
          <p className="text-sm text-textSecondary mt-0.5">
            Encrypted personal profiles, government IDs, and payment card details.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setRevealSensitive(!revealSensitive)}>
            {revealSensitive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            {revealSensitive ? 'Mask Cards' : 'Reveal Cards'}
          </Button>
          <Button onClick={openNew}>
            <Plus className="h-4 w-4" />
            Add Identity
          </Button>
        </div>
      </div>

      {isFormOpen ? (
        <Card className="p-6 max-w-3xl">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-textPrimary">
                {editingId ? 'Edit Identity' : 'New Identity / Payment Card'}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => setIsFormOpen(false)}>
                Cancel
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                placeholder="Profile Title * (e.g. Personal Visa, Work ID)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
              />
              <Select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Input
                placeholder="First Name"
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              />
              <Input
                placeholder="Last Name"
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              />
              <Input
                placeholder="Email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              <Input
                placeholder="Phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
              <Input
                placeholder="Company"
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
              />
              <Input
                placeholder="Country"
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
              />
              <Input
                placeholder="Address Line 1"
                value={form.addressLine1}
                onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
              />
              <Input
                placeholder="City / Postal Code"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
              <Input
                placeholder="Passport Number"
                value={form.passportNumber}
                onChange={(e) => setForm({ ...form, passportNumber: e.target.value })}
              />
              <Input
                placeholder="Driver License Number"
                value={form.licenseNumber}
                onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
              />
            </div>

            <div className="border-t border-border pt-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-textSecondary mb-2">
                Payment Card (Optional)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  placeholder="Cardholder Name"
                  value={form.cardHolder}
                  onChange={(e) => setForm({ ...form, cardHolder: e.target.value })}
                />
                <Input
                  placeholder="Card Number"
                  value={form.cardNumber}
                  onChange={(e) => setForm({ ...form, cardNumber: e.target.value })}
                />
                <Input
                  placeholder="Expiry (MM/YY)"
                  value={form.cardExpiry}
                  onChange={(e) => setForm({ ...form, cardExpiry: e.target.value })}
                />
                <Input
                  type="password"
                  placeholder="CVV"
                  value={form.cardCvv}
                  onChange={(e) => setForm({ ...form, cardCvv: e.target.value })}
                />
              </div>
            </div>

            <Textarea
              rows={2}
              placeholder="Encrypted notes..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setIsFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Encrypting...' : 'Save Identity'}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <>
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-textSecondary absolute left-3.5 top-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search identities or cards..."
              className="pl-10"
            />
          </div>

          {filtered.length === 0 ? (
            <Card className="p-10 text-center flex flex-col items-center gap-2">
              <UserSquare2 className="h-10 w-10 text-textSecondary/40" />
              <div className="text-sm font-medium text-textPrimary">No identities stored yet</div>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filtered.map((item) => (
                <Card key={item.id} className="p-5 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-textPrimary">{item.title}</h3>
                        {item.cardNumber && <Badge variant="accent">Card</Badge>}
                      </div>
                      <div className="text-xs text-textSecondary mt-0.5">
                        {`${item.firstName} ${item.lastName}`.trim() || item.email || 'Profile'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => void onToggleFavorite(item.id)}
                      >
                        <Star
                          className={`h-4 w-4 ${
                            item.favorite ? 'fill-warning text-warning' : 'text-textSecondary'
                          }`}
                        />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEdit(item)}>
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-danger"
                        onClick={() => void onDelete(item.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {item.email && (
                    <div className="flex items-center justify-between text-xs bg-secondaryBg px-3 py-2 rounded-lg border border-border">
                      <span className="text-textSecondary">Email: {item.email}</span>
                      <button
                        type="button"
                        onClick={() => onCopy(item.email, 'Email')}
                        className="text-accent hover:underline flex items-center gap-1"
                      >
                        <Copy className="h-3 w-3" /> Copy
                      </button>
                    </div>
                  )}

                  {item.cardNumber && (
                    <div className="flex items-center justify-between text-xs bg-secondaryBg px-3 py-2 rounded-lg border border-border">
                      <span className="flex items-center gap-2 font-mono text-textPrimary">
                        <CreditCard className="h-3.5 w-3.5 text-accent" />
                        {maskCard(item.cardNumber)}
                        {item.cardExpiry ? ` (${item.cardExpiry})` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onCopy(item.cardNumber, 'Card Number')}
                          className="text-accent hover:underline"
                        >
                          Copy #
                        </button>
                        {item.cardCvv && (
                          <button
                            type="button"
                            onClick={() => onCopy(item.cardCvv, 'CVV')}
                            className="text-accent hover:underline"
                          >
                            CVV
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
