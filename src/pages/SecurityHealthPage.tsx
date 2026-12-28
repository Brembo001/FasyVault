import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { getApi } from '@/lib/api';
import { Badge, Button, Card } from '@/components/ui/primitives';
import type { SecurityHealthReport } from '../../shared/types';

interface SecurityHealthPageProps {
  onOpenPasswordById: (id: string) => void;
}

export function SecurityHealthPage({ onOpenPasswordById }: SecurityHealthPageProps) {
  const [report, setReport] = useState<SecurityHealthReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingBreaches, setCheckingBreaches] = useState(false);

  const runAnalysis = async (withBreaches: boolean) => {
    if (withBreaches) setCheckingBreaches(true);
    else setLoading(true);
    try {
      const res = await getApi().analyzeSecurityHealth(withBreaches);
      setReport(res);
    } finally {
      setLoading(false);
      setCheckingBreaches(false);
    }
  };

  useEffect(() => {
    void runAnalysis(false);
  }, []);

  return (
    <div className="p-6 lg:p-8 flex flex-col gap-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-textPrimary">Password Health Analyzer</h1>
          <p className="text-sm text-textSecondary mt-0.5">
            Local strength, reuse, and optional privacy-preserving k-anonymity breach audit.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => void runAnalysis(false)}
            disabled={loading || checkingBreaches}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh Local Audit
          </Button>
          <Button
            onClick={() => void runAnalysis(true)}
            disabled={loading || checkingBreaches}
          >
            <ShieldAlert className="h-4 w-4" />
            {checkingBreaches ? 'Checking k-Anonymity...' : 'Run Breach Check (k-Anonymity)'}
          </Button>
        </div>
      </div>

      <Card className="p-4 bg-secondaryBg border border-border text-xs text-textSecondary">
        <strong className="text-textPrimary">Privacy Guarantee:</strong> When you run a breach
        check, FasyVault computes the SHA-1 hash locally and transmits{' '}
        <strong>only the first 5 hex characters</strong> to the Pwned Passwords range API. Your
        actual passwords never leave your device. If offline, FasyVault will never falsely claim a
        password is compromised.
      </Card>

      {report && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <Card className="p-4">
              <div className="text-xs text-textSecondary">Overall Score</div>
              <div
                className={`text-3xl font-bold mt-1 ${
                  report.overallScore >= 80
                    ? 'text-success'
                    : report.overallScore >= 55
                      ? 'text-warning'
                      : 'text-danger'
                }`}
              >
                {report.overallScore}%
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-textSecondary">Total Passwords</div>
              <div className="text-3xl font-bold text-textPrimary mt-1">
                {report.totalPasswords}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-textSecondary">Weak Passwords</div>
              <div className="text-3xl font-bold text-danger mt-1">{report.weakCount}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-textSecondary">Reused Passwords</div>
              <div className="text-3xl font-bold text-warning mt-1">{report.reusedCount}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-textSecondary">Known Breaches</div>
              <div className="text-3xl font-bold text-danger mt-1">
                {report.checkedBreaches ? report.breachedCount : '—'}
              </div>
            </Card>
          </div>

          <Card className="p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-accent" />
              <h2 className="text-base font-semibold text-textPrimary">Security Recommendations</h2>
            </div>
            {report.recommendations.map((rec, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 p-3 rounded-xl bg-secondaryBg border border-border text-sm text-textPrimary"
              >
                <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                <span>{rec}</span>
              </div>
            ))}
          </Card>

          <Card className="p-5 flex flex-col gap-3">
            <h2 className="text-base font-semibold text-textPrimary">
              Flagged Credentials ({report.issues.length})
            </h2>
            {report.issues.length === 0 ? (
              <div className="text-sm text-success py-4">
                No weak, short, reused, or breached credentials detected.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {report.issues.map((issue) => (
                  <div
                    key={issue.entryId}
                    className="p-4 rounded-xl bg-secondaryBg border border-border flex flex-wrap items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-warning" />
                        <span className="text-sm font-semibold text-textPrimary">{issue.title}</span>
                        <Badge variant={issue.score < 40 ? 'danger' : 'warning'}>
                          Score: {issue.score}%
                        </Badge>
                      </div>
                      <div className="text-xs text-textSecondary mt-1">
                        {issue.reasons.join(' · ')}
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onOpenPasswordById(issue.entryId)}
                    >
                      Review & Fix
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
