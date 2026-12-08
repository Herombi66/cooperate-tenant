import React, { useEffect, useState } from 'react';
import { FileText, Download, ExternalLink, CheckCircle2, X, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTenant } from '../../contexts/TenantContext';
import { settingsService, BylawInfo } from '../../services/settingsService';
import api from '../../services/api';
import toast from 'react-hot-toast';

const SESSION_KEY = 'bylaw_modal_dismissed';

export const BylawPopupModal: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { tenant, settings } = useTenant();
  const [isOpen, setIsOpen] = useState(false);
  const [bylaw, setBylaw] = useState<BylawInfo | null>(null);
  const [blobPdfUrl, setBlobPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isMemberRole = !!user && !['admin', 'super_admin', 'chairman', 'president', 'treasurer', 'secretary', 'assistant_secretary'].includes(user.role);
  const isEnabled = Boolean(settings?.require_bylaw_popup) || tenant?.id === 'napps-mcs';
  const isFirstTime = Boolean(user && !user.bylawAccepted);

  useEffect(() => {
    if (!user || !isMemberRole || !isEnabled) {
      setIsOpen(false);
      return;
    }

    // Only show after profile is completed
    if (user.profileCompleted === false) {
      setIsOpen(false);
      return;
    }

    // If user already accepted previously, show once per login session (can be cancelled)
    if (user.bylawAccepted && sessionStorage.getItem(SESSION_KEY) === 'true') {
      setIsOpen(false);
      return;
    }

    let cancelled = false;
    let createdObjectUrl: string | null = null;
    const loadBylaw = async () => {
      try {
        setLoading(true);
        const res = await settingsService.getBylaw();
        if (!cancelled && res.success && res.bylaw) {
          setBylaw(res.bylaw);
          try {
            const pdfRes = await api.get('/settings/bylaw/download', { responseType: 'blob' });
            if (!cancelled) {
              const blob = new Blob([pdfRes.data], { type: 'application/pdf' });
              createdObjectUrl = window.URL.createObjectURL(blob);
              setBlobPdfUrl(createdObjectUrl);
            }
          } catch (pdfErr) {
            console.error('Failed to preload bylaw PDF blob:', pdfErr);
          }
          setIsOpen(true);
        } else if (!cancelled && isFirstTime) {
          // Still show summary notice even if PDF hasn't been uploaded yet
          setIsOpen(true);
        }
      } catch (err) {
        console.error('Failed to load bylaw for modal:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadBylaw();
    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        window.URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [user, isMemberRole, isEnabled, isFirstTime]);

  if (!isOpen || !user) return null;

  const pdfUrl = blobPdfUrl || (bylaw ? settingsService.getDownloadBylawUrl() : null);

  const handleClose = () => {
    if (isFirstTime) return; // Cannot cancel until first-time agreement is accepted
    sessionStorage.setItem(SESSION_KEY, 'true');
    setIsOpen(false);
  };

  const handleAgree = async () => {
    if (isFirstTime && !agreed) {
      toast.error('Please tick the confirmation box to agree to the Bye-Law.');
      return;
    }
    try {
      setSubmitting(true);
      await api.post('/auth/accept-bylaw');
      sessionStorage.setItem(SESSION_KEY, 'true');
      await refreshUser();
      toast.success('Thank you for reviewing and accepting the Cooperative Bye-Law.');
      setIsOpen(false);
    } catch (err: any) {
      console.error('Failed to accept bylaw:', err);
      toast.error(err.response?.data?.message || 'Failed to save your acceptance. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async () => {
    if (!bylaw) return;
    try {
      await settingsService.downloadBylawFile(bylaw.filename);
    } catch {
      toast.error('Failed to download Bye-Law PDF');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-800 bg-primary-50/60 dark:bg-gray-800/60">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                {tenant?.name || 'Cooperative'} — Constitution & Bye-Law
              </h2>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                {isFirstTime
                  ? 'Please read and agree to the Cooperative Bye-Law before proceeding.'
                  : 'Quick reminder: Review the Cooperative Bye-Law or close to continue.'}
              </p>
            </div>
          </div>
          {!isFirstTime && (
            <button
              onClick={handleClose}
              className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
            </div>
          ) : bylaw && pdfUrl ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 dark:bg-gray-800/70 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700">
                <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                  <FileText className="w-4 h-4 text-primary-600" />
                  <span className="font-medium truncate max-w-xs sm:max-w-md">{bylaw.originalName || bylaw.filename}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                  <a
                    href={pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Tab
                  </a>
                </div>
              </div>
              <div className="w-full h-[420px] rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800">
                <iframe
                  src={`${pdfUrl}#toolbar=1`}
                  title="Cooperative Bye-Law PDF"
                  className="w-full h-full"
                />
              </div>
            </div>
          ) : (
            <div className="p-5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200">
              <p className="font-semibold mb-1">Cooperative Bye-Law Summary</p>
              <p>
                Members are bound by the registered Constitution &amp; Bye-Law of {tenant?.name || 'the Cooperative'}, including savings obligations, guarantor rules, loan eligibility, and disciplinary provisions.
              </p>
            </div>
          )}

          {isFirstTime && (
            <label className="flex items-start gap-3 p-4 rounded-xl bg-primary-50/70 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800 cursor-pointer">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              <span className="text-sm text-gray-800 dark:text-gray-200">
                I have read and understood the Constitution &amp; Bye-Law of <strong>{tenant?.name || 'the Cooperative'}</strong> and agree to abide by all membership, savings, guarantor, and loan regulations.
              </span>
            </label>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40">
          {!isFirstTime && (
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={isFirstTime ? handleAgree : handleClose}
            disabled={submitting || (isFirstTime && !agreed)}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-lg bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            {submitting ? 'Saving...' : isFirstTime ? 'Agree & Continue' : 'Acknowledge & Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
