import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Copy,
  FileText,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Star,
  UserSquare2,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { formatRelativeDate } from '@/lib/utils';
import type { AppRoute } from '@/types/navigation';
import type { DashboardSummary, PasswordEntry } from '../../shared/types';

interface DashboardPageProps {
  summary: DashboardSummary | null;
  onNavigate: (route: AppRoute) => void;
  onSelectPassword: (entry: PasswordEntry) => void;
  onCopy: (value: string, label: string) => void;
}

export function DashboardPage({
  summary,
  onNavigate,
  onSelectPassword,
  onCopy,
}: DashboardPageProps) {
  if (!summary) {
    return (
      <div className="p-8 text-sm text-textSecondary">Loading encrypted vault summary...</div>
    );
  }

  const { health } = summary;
  const scoreColor =
    health.overallScore >= 80
      ? 'text-success'
      : health.overallScore >= 55
        ? 'text-warning'
        : 'text-danger';

  return (
    <div className="p-6 lg:p-8 flex flex-col gap-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-textPrimary">Security Dashboard</h1>
          <p className="text-sm text-textSecondary mt-0.5">
            Overview of your encrypted vault, recent activity, and credential health.
          </p>
        </div>
        <Button onClick={() => onNavigate('add-password')}>Add Password</Button>
      </div>

      {/* Interactive Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('passwords')}
          className="text-left rounded-2xl bg-card hover:bg-cardHover border border-border p-5 transition-all shadow-card"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-textSecondary">Saved Passwords</span>
            <div className="h-9 w-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center">
              <KeyRound className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-textPrimary">{summary.totalPasswords}</div>
          <div className="text-xs text-textSecondary mt-1 flex items-center gap-1">
            Open vault <ArrowRight className="h-3 w-3" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('notes')}
          className="text-left rounded-2xl bg-card hover:bg-cardHover border border-border p-5 transition-all shadow-card"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-textSecondary">Secure Notes</span>
            <div className="h-9 w-9 rounded-xl bg-accent-secondary/15 text-accent-secondary flex items-center justify-center">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-textPrimary">{summary.totalNotes}</div>
          <div className="text-xs text-textSecondary mt-1 flex items-center gap-1">
            View encrypted notes <ArrowRight className="h-3 w-3" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('identities')}
          className="text-left rounded-2xl bg-card hover:bg-cardHover border border-border p-5 transition-all shadow-card"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-textSecondary">Identities & Cards</span>
            <div className="h-9 w-9 rounded-xl bg-success/15 text-success flex items-center justify-center">
              <UserSquare2 className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-bold text-textPrimary">{summary.totalIdentities}</div>
          <div className="text-xs text-textSecondary mt-1 flex items-center gap-1">
            Manage identities <ArrowRight className="h-3 w-3" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('security')}
          className="text-left rounded-2xl bg-card hover:bg-cardHover border border-border p-5 transition-all shadow-card"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-textSecondary">Vault Health Score</span>
            <div className="h-9 w-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className={`text-3xl font-bold ${scoreColor}`}>{health.overallScore}%</div>
          <div className="text-xs text-textSecondary mt-1">
            {health.weakCount} weak · {health.reusedCount} reused
          </div>
        </button>
      </div>

      {/* Security Warnings & Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-5 lg:col-span-2 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-accent" />
              <h2 className="text-base font-semibold text-textPrimary">Password Security Overview</h2>
            </div>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('security')}>
              Full Audit
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('security')}
              className="p-3.5 rounded-xl bg-secondaryBg border border-border hover:border-danger/40 text-left transition-colors"
            >
              <div className="text-xs text-textSecondary">Weak Passwords</div>
              <div className="text-xl font-bold text-danger mt-1">{health.weakCount}</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('security')}
              className="p-3.5 rounded-xl bg-secondaryBg border border-border hover:border-warning/40 text-left transition-colors"
            >
              <div className="text-xs text-textSecondary">Reused Passwords</div>
              <div className="text-xl font-bold text-warning mt-1">{health.reusedCount}</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('security')}
              className="p-3.5 rounded-xl bg-secondaryBg border border-border hover:border-accent/40 text-left transition-colors"
            >
              <div className="text-xs text-textSecondary">Short (&lt;12 chars)</div>
              <div className="text-xl font-bold text-textPrimary mt-1">{health.shortCount}</div>
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
              Recommendations
            </div>
            {health.recommendations.map((rec, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 p-3 rounded-xl bg-secondaryBg border border-border text-xs text-textPrimary"
              >
                <AlertTriangle className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                <span>{rec}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Favorite Credentials */}
        <Card className="p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-warning" />
              <h2 className="text-base font-semibold text-textPrimary">Favorite Logins</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('favorites')}>
              View all
            </Button>
          </div>

          {summary.favoritePasswords.length === 0 ? (
            <div className="text-xs text-textSecondary py-6 text-center">
              Star any password to pin it here for quick access.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {summary.favoritePasswords.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-secondaryBg border border-border hover:border-accent/30 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectPassword(entry)}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="text-sm font-medium text-textPrimary truncate">
                      {entry.title}
                    </div>
                    <div className="text-xs text-textSecondary truncate">
                      {entry.username || entry.email || entry.websiteName}
                    </div>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Copy password"
                    onClick={() => onCopy(entry.password, 'Password')}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recently Accessed */}
      <Card className="p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-accent-secondary" />
          <h2 className="text-base font-semibold text-textPrimary">Recently Accessed Items</h2>
        </div>

        {summary.recentItems.length === 0 ? (
          <div className="text-xs text-textSecondary py-4">
            No items accessed yet. Open or copy an item to see recent activity here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {summary.recentItems.map((item) => (
              <button
                key={`${item.kind}-${item.id}`}
                type="button"
                onClick={() =>
                  onNavigate(
                    item.kind === 'password'
                      ? 'passwords'
                      : item.kind === 'note'
                        ? 'notes'
                        : 'identities'
                  )
                }
                className="p-3.5 rounded-xl bg-secondaryBg hover:bg-cardHover border border-border text-left transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <Badge variant="accent">{item.kind}</Badge>
                  <span className="text-[11px] text-textSecondary">
                    {formatRelativeDate(item.lastAccessedAt)}
                  </span>
                </div>
                <div className="text-sm font-medium text-textPrimary truncate">{item.title}</div>
                <div className="text-xs text-textSecondary truncate">{item.subtitle}</div>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
