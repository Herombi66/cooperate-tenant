import React, { useEffect, useState, useCallback } from 'react';
import {
  Landmark,
  Search,
  Download,
  Plus,
  RefreshCw,
  FileText,
  ExternalLink,
  X,
  TrendingUp,
  UserCheck,
  Receipt,
  CheckCircle
} from 'lucide-react';
import { NairaSign } from '../components/Common/NairaSign';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useTenant } from '../contexts/TenantContext';
import toast from 'react-hot-toast';
import { API_URL } from '../config';

interface RevenueSummary {
  account_title: string;
  total_registration_fees: number;
  registration_fee_count: number;
  total_monthly_admin_fees: number;
  monthly_admin_fee_count: number;
  total_investment_profits: number;
  investment_profit_count: number;
  total_operational_profits: number;
  operational_profit_count: number;
  total_investment_and_operational_profits: number;
  profit_count: number;
  total_other_income: number;
  other_income_count: number;
  grand_total_balance: number;
  total_entries: number;
}

interface RevenueEntry {
  id: number;
  category: string;
  category_label: string;
  amount: number;
  member_id?: number | null;
  member_application_id?: number | null;
  member_name?: string | null;
  member_psn?: string | null;
  reference?: string | null;
  receipt_url?: string | null;
  description?: string | null;
  approved_by?: number | null;
  approved_by_name?: string | null;
  entry_date: string;
  metadata?: Record<string, any> | null;
}

const CATEGORY_BADGES: Record<string, string> = {
  registration_fee: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  monthly_admin_fee: 'bg-blue-100 text-blue-800 border-blue-200',
  investment_profit: 'bg-purple-100 text-purple-800 border-purple-200',
  operational_profit: 'bg-amber-100 text-amber-800 border-amber-200',
  other_income: 'bg-gray-100 text-gray-800 border-gray-200'
};

export const CooperativeFundPage: React.FC = () => {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const currencySymbol = tenant?.settings?.currency_symbol || '₦';

  const [summary, setSummary] = useState<RevenueSummary | null>(null);
  const [entries, setEntries] = useState<RevenueEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Manual Investment/Operational Profit modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formCategory, setFormCategory] = useState<'investment_profit' | 'operational_profit' | 'other_income'>('investment_profit');
  const [formAmount, setFormAmount] = useState('');
  const [formReference, setFormReference] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Receipt preview modal
  const [previewReceipt, setPreviewReceipt] = useState<{ url: string; title: string } | null>(null);

  const canRecordEntry = ['admin', 'super_admin', 'chairman', 'president', 'treasurer', 'financial_secretary'].includes(
    String(user?.role || '').toLowerCase()
  );

  const resolveUploadUrl = (rawUrl?: string | null) => {
    if (!rawUrl) return '';
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) return rawUrl;
    const base = (API_URL || '').replace(/\/api\/?$/, '');
    return `${base}${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`;
  };

  const fetchLedger = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      params.append('page', String(page));
      params.append('limit', '25');
      if (category && category !== 'all') params.append('category', category);
      if (search.trim()) params.append('search', search.trim());
      if (dateFrom) params.append('date_from', dateFrom);
      if (dateTo) params.append('date_to', dateTo);

      const res = await api.get(`/cooperative-fund/summary?${params.toString()}`);
      if (res.data?.success && res.data?.data) {
        setSummary(res.data.data.summary);
        setEntries(res.data.data.entries || []);
        setTotalPages(res.data.data.pagination?.pages || 1);
        setTotalItems(res.data.data.pagination?.total || 0);
      }
    } catch (error: any) {
      console.error('Failed to load cooperative general fund:', error);
      toast.error(error?.response?.data?.message || 'Failed to load Cooperative General Fund');
    } finally {
      setLoading(false);
    }
  }, [category, search, dateFrom, dateTo, page]);

  useEffect(() => {
    fetchLedger();
  }, [fetchLedger]);

  const handleRecordProfit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(formAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Please enter a valid positive amount');
      return;
    }
    try {
      setSubmitting(true);
      const res = await api.post('/cooperative-fund/entries', {
        category: formCategory,
        amount: amt,
        reference: formReference.trim() || undefined,
        description: formDescription.trim() || undefined,
        entry_date: formDate || undefined
      });
      if (res.data?.success) {
        toast.success('Profit / revenue entry credited to Cooperative General Fund');
        setShowAddModal(false);
        setFormAmount('');
        setFormReference('');
        setFormDescription('');
        fetchLedger();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to record revenue entry');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const params = new URLSearchParams();
      if (category && category !== 'all') params.append('category', category);
      if (search.trim()) params.append('search', search.trim());
      if (dateFrom) params.append('date_from', dateFrom);
      if (dateTo) params.append('date_to', dateTo);

      const res = await api.get(`/cooperative-fund/export?${params.toString()}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `cooperative_general_fund_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Ledger CSV exported');
    } catch {
      toast.error('Failed to export ledger CSV');
    }
  };

  const formatMoney = (val: number) => `${currencySymbol}${(Number(val) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <Landmark className="w-7 h-7 text-emerald-700" />
            Cooperative General Fund &amp; Revenue Account
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Central Source of Funds ledger consolidating approved registration fees, monthly administrative charges, and investment/operational profits.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchLedger}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          {canRecordEntry && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Record Profit / Income
            </button>
          )}
        </div>
      </div>

      {/* Unified Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-emerald-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Registration Fees</span>
            <UserCheck className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-gray-900 mt-2">
            {formatMoney(summary?.total_registration_fees || 0)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {summary?.registration_fee_count || 0} approved member{(summary?.registration_fee_count || 0) === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-blue-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">Monthly Admin Charges</span>
            <Receipt className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-gray-900 mt-2">
            {formatMoney(summary?.total_monthly_admin_fees || 0)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {summary?.monthly_admin_fee_count || 0} collected monthly charge{(summary?.monthly_admin_fee_count || 0) === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-purple-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-purple-700">Investment &amp; Op. Profits</span>
            <TrendingUp className="w-5 h-5 text-purple-600" />
          </div>
          <p className="text-2xl font-bold text-gray-900 mt-2">
            {formatMoney((summary?.total_investment_and_operational_profits || 0) + (summary?.total_other_income || 0))}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {(summary?.profit_count || 0) + (summary?.other_income_count || 0)} profit/income entr{((summary?.profit_count || 0) + (summary?.other_income_count || 0)) === 1 ? 'y' : 'ies'}
          </p>
        </div>

        <div className="bg-gradient-to-br from-emerald-700 to-emerald-900 rounded-xl p-5 shadow-sm text-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-100">Source of Funds Balance</span>
            <NairaSign className="w-5 h-5 text-amber-300" />
          </div>
          <p className="text-2xl font-extrabold mt-2">
            {formatMoney(summary?.grand_total_balance || 0)}
          </p>
          <p className="text-xs text-emerald-100 mt-1">
            Combined grand total ({summary?.total_entries || 0} ledger entries)
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium text-gray-600 mb-1">Search</label>
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Member name, ID, reference, admin..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
        <div className="w-48">
          <label className="block text-xs font-medium text-gray-600 mb-1">Category</label>
          <select
            value={category}
            onChange={(e) => { setCategory(e.target.value); setPage(1); }}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">All Categories</option>
            <option value="registration_fee">Registration Fee</option>
            <option value="monthly_admin_fee">Monthly Admin Charge</option>
            <option value="profits">All Profits (Inv + Op)</option>
            <option value="investment_profit">Investment Profit</option>
            <option value="operational_profit">Operational Profit</option>
            <option value="other_income">Other Income</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">From</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">To</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg"
          />
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Date</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Member Name / ID</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Category</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Description</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Ref / Receipt</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Approved By</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase">Credit Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                    Loading Cooperative General Fund ledger...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                    No revenue ledger entries found yet. Approved registration fees, monthly admin charges, and recorded profits will appear here automatically.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-gray-50/70">
                    <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                      {entry.entry_date ? new Date(entry.entry_date).toLocaleDateString('en-NG', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {entry.member_name ? (
                        <div>
                          <div className="font-medium text-gray-900">{entry.member_name}</div>
                          {entry.member_psn && <div className="text-xs font-mono text-gray-500">{entry.member_psn}</div>}
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400">Cooperative-wide</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${CATEGORY_BADGES[entry.category] || CATEGORY_BADGES.other_income}`}>
                        {entry.category_label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-700 max-w-xs truncate" title={entry.description || ''}>
                      {entry.description || '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {entry.reference && <span className="text-xs font-mono text-gray-600">{entry.reference}</span>}
                        {entry.receipt_url && (
                          <button
                            type="button"
                            onClick={() => setPreviewReceipt({
                              url: resolveUploadUrl(entry.receipt_url),
                              title: `${entry.category_label} Receipt — ${entry.member_name || entry.reference || `#${entry.id}`}`
                            })}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
                          >
                            <FileText className="w-3 h-3" />
                            Receipt
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-700">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                        {entry.approved_by_name || 'Administrator'}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right font-bold text-emerald-700">
                      + {formatMoney(entry.amount)}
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
            <span>Showing page {page} of {totalPages} ({totalItems} total entries)</span>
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

      {/* Add Investment / Operational Profit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">Record Profit / Cooperative Income</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRecordProfit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Revenue Category *</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as any)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="investment_profit">Investment Profit</option>
                  <option value="operational_profit">Operational Profit</option>
                  <option value="other_income">Other Cooperative Income</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Amount ({currencySymbol}) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  placeholder="e.g. 250000"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Reference</label>
                  <input
                    type="text"
                    value={formReference}
                    onChange={(e) => setFormReference(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    placeholder="e.g. INV-2026-Q4"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description *</label>
                <textarea
                  required
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  placeholder="Describe the investment return or operational income source..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Credit General Fund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Preview Modal */}
      {previewReceipt && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 truncate">{previewReceipt.title}</h3>
              <div className="flex items-center gap-2">
                <a
                  href={previewReceipt.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open / Download
                </a>
                <button type="button" onClick={() => setPreviewReceipt(null)} className="text-gray-400 hover:text-gray-700">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto flex-1 bg-gray-100 flex items-center justify-center">
              {previewReceipt.url.toLowerCase().endsWith('.pdf') ? (
                <iframe src={previewReceipt.url} title="Payment Receipt" className="w-full h-[70vh] rounded border bg-white" />
              ) : (
                <img src={previewReceipt.url} alt="Payment Receipt" className="max-h-[70vh] object-contain rounded shadow" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
