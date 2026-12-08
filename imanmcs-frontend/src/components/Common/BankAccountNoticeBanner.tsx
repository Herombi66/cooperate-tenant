import React, { useEffect, useState } from 'react';
import { Landmark, Copy, Check, X } from 'lucide-react';
import { useTenant } from '../../contexts/TenantContext';
import { useAuth } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';

export const BankAccountNoticeBanner: React.FC = () => {
  const { tenant } = useTenant();
  const { user, isAuthenticated } = useAuth();
  const notice = tenant?.settings?.bank_account_notice;

  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const isEnabled = Boolean(
    isAuthenticated &&
    user &&
    notice?.enabled &&
    notice?.account_number &&
    notice?.bank_name
  );
  const durationSec = Math.max(3, Math.min(60, Number(notice?.display_seconds) || 8));

  useEffect(() => {
    if (!isEnabled) {
      setVisible(false);
      return;
    }

    setVisible(true);
    setSecondsLeft(durationSec);

    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setVisible(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isEnabled, durationSec, tenant?.id, user?.id]);

  if (!visible || !isEnabled) return null;

  const handleCopy = () => {
    if (!notice?.account_number) return;
    navigator.clipboard?.writeText(String(notice.account_number));
    setCopied(true);
    toast.success('Account number copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  const progressPct = Math.max(0, Math.min(100, (secondsLeft / durationSec) * 100));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[90] max-w-sm w-[calc(100vw-2rem)] bg-white dark:bg-gray-900 border-2 border-emerald-600 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="bg-emerald-700 text-white px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
          <Landmark className="w-4 h-4 text-yellow-300" />
          <span>Official Payment Account</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] bg-emerald-900/60 px-2 py-0.5 rounded-full font-mono">
            {secondsLeft}s
          </span>
          <button
            type="button"
            onClick={() => setVisible(false)}
            className="text-emerald-100 hover:text-white transition-colors"
            aria-label="Dismiss account notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-2">
        <div className="text-xs font-semibold text-gray-500 dark:text-gray-400">
          Account Details for {notice.account_name || tenant?.name || 'Cooperative'}:
        </div>
        <div className="flex items-center justify-between gap-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3 py-2.5">
          <div>
            <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase">
              {notice.bank_name}
            </div>
            <div className="text-lg font-extrabold tracking-wider text-gray-900 dark:text-white font-mono">
              {notice.account_number}
            </div>
            {notice.account_name && (
              <div className="text-xs text-gray-600 dark:text-gray-300 font-medium">
                {notice.account_name}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p className="text-[11px] text-gray-500 dark:text-gray-400">
          Transfer your monthly savings to this account and upload your receipt on the portal.
        </p>
      </div>

      <div className="h-1 bg-gray-100 dark:bg-gray-800 w-full">
        <div
          className="h-full bg-yellow-400 transition-all duration-1000 ease-linear"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
};
