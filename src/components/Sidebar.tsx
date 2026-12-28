import React from 'react';
import {
  FileText,
  FolderKanban,
  Info,
  KeyRound,
  LayoutDashboard,
  Lock,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  UserSquare2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AppRoute } from '@/types/navigation';
import { Button } from '@/components/ui/primitives';

interface SidebarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onNewPassword: () => void;
  onLockVault: () => void;
  counts: {
    passwords: number;
    favorites: number;
    notes: number;
    identities: number;
    weakOrReused: number;
  };
}

export function Sidebar({
  activeRoute,
  onNavigate,
  onNewPassword,
  onLockVault,
  counts,
}: SidebarProps) {
  const navGroups: Array<{
    label: string;
    items: Array<{
      id: AppRoute;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      badgeVariant?: 'default' | 'danger';
    }>;
  }> = [
    {
      label: 'Vault',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'passwords', label: 'All Passwords', icon: KeyRound, badge: counts.passwords },
        { id: 'favorites', label: 'Favorites', icon: Star, badge: counts.favorites },
        { id: 'notes', label: 'Secure Notes', icon: FileText, badge: counts.notes },
        { id: 'identities', label: 'Identities & Cards', icon: UserSquare2, badge: counts.identities },
        { id: 'categories', label: 'Categories', icon: FolderKanban },
      ],
    },
    {
      label: 'Tools & Security',
      items: [
        { id: 'generator', label: 'Password Generator', icon: Sparkles },
        {
          id: 'security',
          label: 'Security Health',
          icon: ShieldAlert,
          badge: counts.weakOrReused > 0 ? counts.weakOrReused : undefined,
          badgeVariant: 'danger',
        },
        { id: 'import-export', label: 'Import / Export', icon: Upload },
      ],
    },
    {
      label: 'System',
      items: [
        { id: 'settings', label: 'Settings', icon: Settings },
        { id: 'about', label: 'About', icon: Info },
      ],
    },
  ];

  const isPasswordRoute =
    activeRoute === 'passwords' ||
    activeRoute === 'password-details' ||
    activeRoute === 'add-password' ||
    activeRoute === 'edit-password';

  return (
    <aside className="w-64 shrink-0 h-screen bg-secondaryBg border-r border-border flex flex-col justify-between select-none">
      <div className="p-4 flex flex-col gap-4 overflow-y-auto">
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-accent to-accent-secondary flex items-center justify-center shadow-glow">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-textPrimary">FasyVault</div>
            <div className="text-[11px] text-textSecondary">Zero-Knowledge Vault</div>
          </div>
        </div>

        <Button onClick={onNewPassword} className="w-full justify-center">
          <Plus className="h-4 w-4" />
          New Password
        </Button>

        {/* Navigation Groups */}
        <nav className="flex flex-col gap-5" aria-label="Main navigation">
          {navGroups.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              <div className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-textSecondary/70">
                {group.label}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.id === 'passwords' ? isPasswordRoute : activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={cn(
                      'w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-accent/40',
                      active
                        ? 'bg-accent/15 text-textPrimary border border-accent/25'
                        : 'text-textSecondary hover:text-textPrimary hover:bg-cardHover border border-transparent'
                    )}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-accent' : '')} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={cn(
                          'text-[11px] px-2 py-0.5 rounded-full font-semibold',
                          item.badgeVariant === 'danger'
                            ? 'bg-danger/20 text-danger'
                            : 'bg-card text-textSecondary'
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Footer Lock */}
      <div className="p-4 border-t border-border">
        <Button
          variant="outline"
          className="w-full justify-center"
          onClick={onLockVault}
          title="Lock Vault (Ctrl+Shift+L)"
        >
          <Lock className="h-4 w-4" />
          Lock Vault
        </Button>
      </div>
    </aside>
  );
}
