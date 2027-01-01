import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
  Globe,
  Clock,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';

interface ValidationLog {
  id: number;
  created_at: string;
  outcome: 'successful' | 'unsuccessful';
  eligible: boolean;
  trigger: string;
  endpoint: string;
  membership_id: string;
  member_name: string | null;
  applicant_name: string;
  applicant_psn: string | null;
  loan_amount: number | null;
  http_status: number | null;
  network_error: boolean;
  duration_ms: number | null;
  decision_message: string;
  validation_token: string | null;
}

interface ValidationSummary {
  total: number;
  successful: number;
  unsuccessful: number;
  network_errors: number;
  success_rate: number;
}

export const NappsPortalValidationLogsPanel: React.FC = () => {
  const [logs, setLogs] = useState<ValidationLog[]>([]);
  const [summary, setSummary] = useState<ValidationSummary>({
    total: 0,
    successful: 0,
    unsuccessful: 0,
    network_errors: 0,
    success_rate: 0
  });
  const [configured, setConfigured] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'successful' | 'unsuccessful'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      params.append('status', statusFilter);
      params.append('page', String(page));
      params.append('limit', '10');
      if (search.trim()) params.append('search', search.trim());

      const res = await api.get(`/loans/napps-validation-logs?${params.toString()}`);
      if (res.data?.success && res.data?.data) {
        setLogs(res.data.data.logs || []);
        setSummary(res.data.data.summary || { total: 0, successful: 0, unsuccessful: 0, network_errors: 0, success_rate: 0 });
        setConfigured(Boolean(res.data.data.configured));
        setTotalPages(res.data.data.pagination?.pages || 1);
      }
    } catch (err: any) {
      console.error('Failed to fetch NAPPS portal validation logs:', err);
      toast.error(err?.response?.data?.message || 'Failed to load NAPPS portal validation tracker');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, page]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const formatTrigger = (t: string) => {
    if (t === 'loan_submission') return 'Loan Submission';
    if (t === 'live_check') return 'Live Pre-Check';
    if (t === 'batch_check') return 'Batch Check';
    return 'Validation';
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-gradient-to-r from-emerald-50/70 to-white">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-gray-900">
                NAPPS Gombe Portal — Loan Validation API Tracker
              </h2>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                configured
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  : 'bg-amber-100 text-amber-800 border-amber-200'
              }`}>
                <Activity className="w-3 h-3" />
                {configured ? 'API Connected' : 'API Key Missing'}
              </span>
            </div>
            <p className="text-xs text-gray-600 mt-0.5">
              Live audit log of every member annual dues verification fetched from <span className="font-mono">nappsgombe.org</span> during loan applications, including exact pass/block reasons.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchLogs}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-gray-50/70 border-b border-gray-200">
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <div className="text-[11px] font-semibold uppercase text-gray-500">Total API Fetches</div>
          <div className="text-xl font-bold text-gray-900 mt-1">{summary.total}</div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-3">
          <div className="text-[11px] font-semibold uppercase text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Successful (Eligible)
          </div>
          <div className="text-xl font-bold text-emerald-700 mt-1">{summary.successful}</div>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 p-3">
          <div className="text-[11px] font-semibold uppercase text-rose-700 flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5" /> Unsuccessful / Blocked
          </div>
          <div className="text-xl font-bold text-rose-700 mt-1">
            {summary.unsuccessful}
            {summary.network_errors > 0 && (
              <span className="text-xs font-normal text-rose-500 ml-1.5">({summary.network_errors} net err)</span>
            )}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-200 p-3">
          <div className="text-[11px] font-semibold uppercase text-blue-700">Approval / Pass Rate</div>
          <div className="text-xl font-bold text-blue-700 mt-1">{summary.success_rate}%</div>
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 self-start">
          {(['all', 'successful', 'unsuccessful'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => { setStatusFilter(tab); setPage(1); }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition ${
                statusFilter === tab
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab === 'all' ? `All (${summary.total})` : tab === 'successful' ? `Successful (${summary.successful})` : `Unsuccessful (${summary.unsuccessful})`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search ID, member, reason, token..."
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 text-xs">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-gray-600 uppercase">Date / Time</th>
              <th className="px-4 py-3 text-left font-semibold text-gray-600 uppercase">Applicant</th>
              <th className="px-4 py-3 text-left font-semibold text-gray-600 uppercase">NAPPS ID / Portal Name</th>
              <th className="px-4 py-3 text-left font-semibold text-gray-600 uppercase">Loan Amount</th>
              <th className="px-4 py-3 text-left font-semibold text-gray-600 uppercase">Outcome &amp; API Status</th>
              <th className="px-4 py-3 text-left font-semibold text-gray-600 uppercase">NAPPS Gombe Reason &amp; Token</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  Loading NAPPS Gombe portal validation logs...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No NAPPS Gombe API validation attempts recorded yet. When members verify their annual dues or submit a loan application, every API result and reason will appear here.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-gray-50/70 align-top">
                  <td className="px-4 py-3 whitespace-nowrap text-gray-600">
                    <div>{new Date(log.created_at).toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' })}</div>
                    <div className="text-[11px] text-gray-400 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" />
                      {new Date(log.created_at).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-gray-900">{log.applicant_name}</div>
                    {log.applicant_psn && <div className="font-mono text-[11px] text-gray-500">{log.applicant_psn}</div>}
                    <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] font-medium rounded bg-gray-100 text-gray-600">
                      {formatTrigger(log.trigger)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-gray-900">{log.membership_id}</div>
                    {log.member_name && <div className="text-gray-600 mt-0.5">{log.member_name}</div>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-semibold text-gray-800">
                    {log.loan_amount !== null && log.loan_amount > 0 ? `₦${Number(log.loan_amount).toLocaleString()}` : '—'}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {log.eligible ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" /> Successful
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-200">
                        {log.network_error ? <AlertTriangle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        {log.network_error ? 'Network Error' : 'Unsuccessful'}
                      </span>
                    )}
                    <div className="text-[10px] text-gray-500 mt-1 font-mono">
                      {log.http_status ? `HTTP ${log.http_status}` : (log.network_error ? 'No Response' : '—')}
                      {log.duration_ms !== null ? ` • ${log.duration_ms}ms` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 max-w-md">
                    <div className={`font-medium leading-snug ${log.eligible ? 'text-emerald-900' : 'text-rose-800'}`}>
                      {log.decision_message}
                    </div>
                    {log.validation_token && (
                      <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200">
                        <ShieldCheck className="w-3 h-3 shrink-0" />
                        Token: {log.validation_token}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-between text-xs text-gray-600">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 bg-white border border-gray-300 rounded disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 bg-white border border-gray-300 rounded disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
