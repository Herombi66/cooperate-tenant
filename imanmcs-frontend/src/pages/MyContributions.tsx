import React, { useState, useEffect } from 'react';
import {
  Calendar, TrendingUp, Download, Filter,
  CheckCircle, Clock, Target, PiggyBank, BarChart3, Upload, X, FileText, Landmark, ExternalLink
} from 'lucide-react';
import { NairaSign } from '../components/Common/NairaSign';
import { useAuth } from '../contexts/AuthContext';
import { useTenant } from '../contexts/TenantContext';
import { API_URL } from '../config';
import api from '../services/api';
import toast from 'react-hot-toast';

interface Contribution {
  id: string;
  month: number;
  year: number;
  period: string;
  savings: number;
  investment: number;
  fixedDeposit: number;
  targetSaving: number;
  adminFee: number;
  grossAmount: number;
  feeLabel?: string | null;
  enteredSavings?: number | null;
  enteredInvestment?: number | null;
  enteredTargetSaving?: number | null;
  total: number;
  date: string;
  status: 'confirmed' | 'pending' | 'processing' | 'rejected';
  receiptUrl?: string | null;
  notes?: string | null;
  rejectionReason?: string | null;
}

interface ContributionIncreaseRequest {
  id: number;
  current_amount: string;
  requested_amount: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  member_note: string | null;
  review_comment: string | null;
  supporting_document_url?: string | null;
  supporting_document_name?: string | null;
  requested_at: string;
  reviewed_at?: string | null;
}

interface CommitmentInfo {
  current_amount: number;
  rules: {
    min: number;
    max: number;
    min_increase_percent: number;
    max_increase_percent: number | null;
  };
  pending_request: ContributionIncreaseRequest | null;
}

export const MyContributions: React.FC = () => {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const contributionMode = tenant?.settings?.contribution_mode || 'deduct_at_source';
  const allowSelfUpload = contributionMode === 'member_self_upload' || contributionMode === 'both';
  const bankNotice = tenant?.settings?.bank_account_notice;
  const currencySymbol = tenant?.settings?.currency_symbol || '₦';
  const registrationFeeAmount = tenant?.settings?.auto_deduct_registration_fee === false
    ? 0
    : Number(tenant?.settings?.registration_fee ?? 2000);
  const monthlyAdminFeeAmount = tenant?.settings?.auto_deduct_monthly_admin_fee === false
    ? 0
    : Number(tenant?.settings?.monthly_admin_fee ?? 1000);

  const [selectedPeriod, setSelectedPeriod] = useState('all');
  const [viewMode, setViewMode] = useState<'table' | 'chart'>('table');
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [selectedReceiptContrib, setSelectedReceiptContrib] = useState<Contribution | null>(null);
  const [loading, setLoading] = useState(true);
  const [commitment, setCommitment] = useState<CommitmentInfo | null>(null);
  const [increaseRequests, setIncreaseRequests] = useState<ContributionIncreaseRequest[]>([]);
  const [loadingIncreaseRequests, setLoadingIncreaseRequests] = useState(false);
  const [showIncreaseModal, setShowIncreaseModal] = useState(false);
  const [requestedAmount, setRequestedAmount] = useState('');
  const [memberNote, setMemberNote] = useState('');
  const [supportingDoc, setSupportingDoc] = useState<File | null>(null);
  const [submittingIncrease, setSubmittingIncrease] = useState(false);

  // Member Self-Upload Monthly Savings Modal state
  const now = new Date();
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadMonth, setUploadMonth] = useState<number>(now.getMonth() + 1);
  const [uploadYear, setUploadYear] = useState<number>(now.getFullYear());
  const [uploadSavings, setUploadSavings] = useState<string>('');
  const [uploadInvestment, setUploadInvestment] = useState<string>('0');
  const [uploadTargetSaving, setUploadTargetSaving] = useState<string>('0');
  const [uploadNotes, setUploadNotes] = useState<string>('');
  const [uploadReceipt, setUploadReceipt] = useState<File | null>(null);
  const [submittingUpload, setSubmittingUpload] = useState(false);

  useEffect(() => {
    fetchMyContributions();
    fetchCommitment();
    fetchMyIncreaseRequests();
  }, []);

  const fetchCommitment = async () => {
    try {
      const res = await api.get('/contributions/commitment');
      if (res.data?.success) {
        setCommitment(res.data.commitment as CommitmentInfo);
      }
    } catch {
      setCommitment(null);
    }
  };

  const fetchMyIncreaseRequests = async () => {
    try {
      setLoadingIncreaseRequests(true);
      const res = await api.get('/contributions/increase-requests/my');
      if (res.data?.success) {
        setIncreaseRequests((res.data.requests || []) as ContributionIncreaseRequest[]);
      } else {
        setIncreaseRequests([]);
      }
    } catch {
      setIncreaseRequests([]);
    } finally {
      setLoadingIncreaseRequests(false);
    }
  };

  const submitIncreaseRequest = async () => {
    const amount = Number(requestedAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Please enter a valid requested amount');
      return;
    }
    if (!memberNote.trim()) {
      toast.error('Please provide a justification / reason');
      return;
    }

    try {
      setSubmittingIncrease(true);
      const form = new FormData();
      form.append('requested_amount', String(amount));
      form.append('member_note', memberNote.trim());
      if (supportingDoc) {
        form.append('supporting_document', supportingDoc);
      }

      const res = await api.post('/contributions/increase-requests', form);
      if (res.data?.success) {
        toast.success('Request submitted');
        setShowIncreaseModal(false);
        setRequestedAmount('');
        setMemberNote('');
        setSupportingDoc(null);
        await fetchCommitment();
        await fetchMyIncreaseRequests();
      } else {
        toast.error(res.data?.message || 'Failed to submit request');
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Failed to submit request');
    } finally {
      setSubmittingIncrease(false);
    }
  };

  const fetchMyContributions = async () => {
    try {
      setLoading(true);
      // Get contributions for the current user (member)
      const response = await api.get('/contributions/', {
        params: {
          user_id: user?.id // Only get contributions for the current user
        }
      });

      // Transform the backend data to match our interface
      const contribData = response.data.contributions.map((contrib: any) => {
        const savings = parseFloat(contrib.savings) || 0;
        const investment = parseFloat(contrib.investment) || 0;
        const fixedDeposit = parseFloat(contrib.fixed_deposit) || 0;
        const targetSaving = parseFloat(contrib.target_saving) || 0;
        const total = parseFloat(contrib.total_amount) || 0;
        const meta = contrib.metadata || {};
        const hasFeeMeta = meta.fee_deducted !== undefined && meta.fee_deducted !== null;
        const adminFee = hasFeeMeta ? Number(meta.fee_deducted) || 0 : monthlyAdminFeeAmount;
        const grossAmount = meta.gross_amount !== undefined && meta.gross_amount !== null
          ? Number(meta.gross_amount) || 0
          : total + adminFee;
        const feeLabel = meta.fee_label || (adminFee > 0 ? 'Monthly Admin Fee' : null);

        return {
          id: contrib.id.toString(),
          month: Number(contrib.month),
          year: Number(contrib.year),
          period: `${contrib.month}/${contrib.year}`,
          savings,
          investment,
          fixedDeposit,
          targetSaving,
          adminFee,
          grossAmount,
          feeLabel,
          enteredSavings: meta.entered_savings !== undefined && meta.entered_savings !== null ? Number(meta.entered_savings) : null,
          enteredInvestment: meta.entered_investment !== undefined && meta.entered_investment !== null ? Number(meta.entered_investment) : null,
          enteredTargetSaving: meta.entered_target_saving !== undefined && meta.entered_target_saving !== null ? Number(meta.entered_target_saving) : null,
          total,
          date: new Date(contrib.contribution_date).toLocaleDateString('en-US'),
          status: contrib.status === 'approved' ? 'confirmed' : contrib.status,
          receiptUrl: meta.receipt_url || null,
          notes: contrib.notes || null,
          rejectionReason: meta.rejection_reason || null
        };
      });

      setContributions(contribData);
    } catch (error) {
      console.error('Error fetching contributions:', error);
      toast.error('Failed to load your contributions');
      // Fallback to empty array
      setContributions([]);
    } finally {
      setLoading(false);
    }
  };

  const existingForSelectedPeriod = contributions.find(
    (c) => c.month === uploadMonth && c.year === uploadYear
  );

  // Live receipt & fee deduction calculations for the upload modal
  const priorNonRejectedCount = contributions.filter(
    (c) => c.status !== 'rejected' && c.id !== existingForSelectedPeriod?.id
  ).length;
  const isFirstContributionUpload = priorNonRejectedCount === 0;
  const uploadApplicableFee = isFirstContributionUpload ? registrationFeeAmount : monthlyAdminFeeAmount;
  const uploadFeeLabel = isFirstContributionUpload ? 'Registration / Entrance Fee' : 'Monthly Admin Fee';
  const uploadSavNum = Math.max(0, parseFloat(uploadSavings) || 0);
  const uploadInvNum = Math.max(0, parseFloat(uploadInvestment) || 0);
  const uploadTgtNum = Math.max(0, parseFloat(uploadTargetSaving) || 0);
  const uploadGrossTotal = uploadSavNum + uploadInvNum + uploadTgtNum;
  const uploadNetTotal = Math.max(0, uploadGrossTotal - uploadApplicableFee);
  const uploadNetSavings = uploadGrossTotal > 0 ? Math.round((uploadSavNum / uploadGrossTotal) * uploadNetTotal * 100) / 100 : 0;
  const uploadNetInvestment = uploadGrossTotal > 0 ? Math.round((uploadInvNum / uploadGrossTotal) * uploadNetTotal * 100) / 100 : 0;
  const uploadNetTarget = uploadGrossTotal > 0
    ? Math.max(0, Math.round((uploadNetTotal - uploadNetSavings - uploadNetInvestment) * 100) / 100)
    : 0;
  const uploadFeeExceedsGross = uploadApplicableFee > 0 && uploadGrossTotal > 0 && uploadGrossTotal <= uploadApplicableFee;

  useEffect(() => {
    if (!showUploadModal) return;
    if (existingForSelectedPeriod) {
      setUploadSavings(String(existingForSelectedPeriod.enteredSavings ?? existingForSelectedPeriod.savings ?? 0));
      setUploadInvestment(String(existingForSelectedPeriod.enteredInvestment ?? existingForSelectedPeriod.investment ?? 0));
      setUploadTargetSaving(String(existingForSelectedPeriod.enteredTargetSaving ?? existingForSelectedPeriod.targetSaving ?? 0));
      setUploadNotes(existingForSelectedPeriod.notes || '');
    } else {
      setUploadSavings(String(commitment?.current_amount || ''));
      setUploadInvestment('0');
      setUploadTargetSaving('0');
      setUploadNotes('');
    }
    setUploadReceipt(null);
  }, [showUploadModal, uploadMonth, uploadYear]);

  const handleMemberUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const sav = parseFloat(uploadSavings) || 0;
    const inv = parseFloat(uploadInvestment) || 0;
    const tgt = parseFloat(uploadTargetSaving) || 0;
    if (sav + inv + tgt <= 0) {
      toast.error('Total amount must be greater than 0');
      return;
    }
    if (uploadApplicableFee > 0 && sav + inv + tgt <= uploadApplicableFee) {
      toast.error(`Total receipt amount must exceed ${currencySymbol}${uploadApplicableFee.toLocaleString()} (${uploadFeeLabel})`);
      return;
    }
    if (!uploadReceipt && !existingForSelectedPeriod?.receiptUrl) {
      toast.error('Please attach your payment receipt');
      return;
    }
    try {
      setSubmittingUpload(true);
      const fd = new FormData();
      fd.append('month', String(uploadMonth));
      fd.append('year', String(uploadYear));
      fd.append('savings', String(sav));
      fd.append('investment', String(inv));
      fd.append('target_saving', String(tgt));
      fd.append('payment_method', 'bank_transfer');
      if (uploadNotes.trim()) fd.append('notes', uploadNotes.trim());
      if (uploadReceipt) fd.append('receipt', uploadReceipt);

      const res = await api.post('/contributions/member-upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data?.success) {
        toast.success(res.data.message || 'Monthly contribution uploaded!');
        setShowUploadModal(false);
        setUploadNotes('');
        setUploadReceipt(null);
        fetchMyContributions();
      } else {
        toast.error(res.data?.message || 'Upload failed');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to upload contribution');
    } finally {
      setSubmittingUpload(false);
    }
  };

  const filteredContributions = contributions.filter(contrib =>
    selectedPeriod === 'all' || contrib.period.includes(selectedPeriod)
  );

  const totalSavings = contributions.reduce((sum, contrib) => sum + contrib.savings, 0);
  const totalInvestment = contributions.reduce((sum, contrib) => sum + contrib.investment, 0);
  const totalFixedDeposit = contributions.reduce((sum, contrib) => sum + contrib.fixedDeposit, 0);
  const totalTargetSaving = contributions.reduce((sum, contrib) => sum + contrib.targetSaving, 0);
  const totalFeesDeducted = contributions.reduce((sum, contrib) => sum + (contrib.status === 'rejected' ? 0 : contrib.adminFee), 0);
  const grandTotal = totalSavings + totalInvestment + totalFixedDeposit + totalTargetSaving + totalFeesDeducted;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'confirmed': return 'bg-green-100 text-green-800';
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'rejected': return 'bg-red-100 text-red-800';
      case 'processing': return 'bg-primary-100 text-primary-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'confirmed': return <CheckCircle className="w-4 h-4" />;
      case 'pending': return <Clock className="w-4 h-4" />;
      case 'processing': return <Clock className="w-4 h-4" />;
      default: return <Clock className="w-4 h-4" />;
    }
  };

  const exportContributions = () => {
    const csvContent = [
      ['Period', 'Savings (₦)', 'Investment (₦)', 'Fixed Deposit (₦)', 'Target Saving (₦)', 'Admin Fee (₦)', 'Total (₦)', 'Date', 'Status'].join(','),
      ...filteredContributions.map(contrib => [
        contrib.period,
        contrib.savings,
        contrib.investment,
        contrib.fixedDeposit,
        contrib.targetSaving,
        contrib.adminFee,
        contrib.total,
        contrib.date,
        contrib.status
      ].join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my_contributions_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Contributions</h1>
          <p className="text-gray-600">Track your savings, investment, and target saving contributions</p>
        </div>
        {allowSelfUpload && (
          <button
            onClick={() => setShowUploadModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm shadow-sm transition-colors"
          >
            <Upload className="w-4 h-4" />
            Upload / Update Monthly Savings
          </button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <PiggyBank className="w-8 h-8 text-primary-500" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Savings</p>
              <p className="text-2xl font-bold text-gray-900">₦{totalSavings.toLocaleString()}</p>
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <TrendingUp className="w-8 h-8 text-purple-500" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Investment</p>
              <p className="text-2xl font-bold text-gray-900">₦{totalInvestment.toLocaleString()}</p>
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <Target className="w-8 h-8 text-green-500" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Fixed Deposit</p>
              <p className="text-2xl font-bold text-gray-900">₦{totalFixedDeposit.toLocaleString()}</p>
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center">
            <NairaSign className="w-8 h-8 text-orange-500" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Grand Total</p>
              <p className="text-2xl font-bold text-gray-900">₦{grandTotal.toLocaleString()}</p>
            </div>
          </div>
        </div>
      </div>

      {contributionMode !== 'member_self_upload' && (
        <>
          <div className="bg-white p-6 rounded-lg shadow mb-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Contribution Commitment</h2>
            <p className="text-sm text-gray-600">Request an increase to your monthly commitment</p>
            <div className="mt-3 space-y-1 text-sm text-gray-700">
              <div>
                Current commitment:{' '}
                <span className="font-medium">
                  ₦{Number(commitment?.current_amount || 0).toLocaleString()}
                </span>
              </div>
              {commitment?.rules ? (
                <div className="text-gray-600">
                  Limits: ₦{Number(commitment.rules.min).toLocaleString()} – ₦{Number(commitment.rules.max).toLocaleString()}
                  {Number(commitment.rules.min_increase_percent) > 0 ? (
                    <> · Min increase: {Number(commitment.rules.min_increase_percent)}%</>
                  ) : null}
                  {commitment.rules.max_increase_percent !== null ? (
                    <> · Max increase: {Number(commitment.rules.max_increase_percent)}%</>
                  ) : null}
                </div>
              ) : null}
              {commitment?.pending_request ? (
                <div className="text-yellow-700">
                  Pending request: ₦{Number(commitment.pending_request.requested_amount).toLocaleString()} (submitted{' '}
                  {new Date(commitment.pending_request.requested_at).toLocaleDateString('en-US')})
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowIncreaseModal(true)}
              disabled={!!commitment?.pending_request}
              className={`inline-flex items-center px-4 py-2 rounded-lg text-white ${
                commitment?.pending_request ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary-500 hover:bg-primary-600'
              }`}
            >
              <Upload className="w-4 h-4 mr-2" />
              Request Increase
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow mb-6 overflow-hidden">
        <div className="p-6 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Increase Requests</h2>
            <p className="text-sm text-gray-600">Track your submitted requests and decisions</p>
          </div>
          {loadingIncreaseRequests ? (
            <span className="text-sm text-gray-500">Loading…</span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Current</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Requested</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Note</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Document</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Admin Comment</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {increaseRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-6 text-sm text-gray-500">
                    No increase requests yet.
                  </td>
                </tr>
              ) : (
                increaseRequests.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                      {new Date(r.requested_at).toLocaleDateString('en-US')}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                      ₦{Number(r.current_amount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      ₦{Number(r.requested_amount).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          r.status === 'APPROVED'
                            ? 'bg-green-100 text-green-800'
                            : r.status === 'REJECTED'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700 max-w-[280px]">
                      {r.member_note || '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {r.supporting_document_url ? (
                        <a
                          href={`${api.defaults.baseURL}${r.supporting_document_url}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center text-primary-600 hover:text-primary-700"
                        >
                          <FileText className="w-4 h-4 mr-1" />
                          {r.supporting_document_name || 'View'}
                        </a>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700 max-w-[280px]">
                      {r.review_comment || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Controls */}
      <div className="bg-white p-6 rounded-lg shadow mb-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0">
          <div className="flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-4">
            <div className="relative">
              <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="pl-10 pr-8 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              >
                <option value="all">All Periods</option>
                <option value="2025">2025</option>
                <option value="2024">2024</option>
                <option value="2023">2023</option>
              </select>
            </div>
            
            <div className="flex bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setViewMode('table')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                📊 Table View
              </button>
              <button
                onClick={() => setViewMode('chart')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  viewMode === 'chart'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                📈 Chart View
              </button>
            </div>
          </div>
          
          <button 
            onClick={exportContributions}
            className="flex items-center px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600"
          >
            <Download className="w-4 h-4 mr-2" />
            Export Data
          </button>
        </div>
      </div>

      {/* Content */}
      {viewMode === 'table' ? (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Period</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Savings (Net)</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Investment (Net)</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fixed Deposit</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fee Deducted</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Net Credited</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status / Receipt</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredContributions.map((contribution) => (
                  <tr key={contribution.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{contribution.period}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{currencySymbol}{contribution.savings.toLocaleString()}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{currencySymbol}{contribution.investment.toLocaleString()}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{currencySymbol}{contribution.fixedDeposit.toLocaleString()}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-amber-700">
                        {contribution.adminFee > 0 ? `-${currencySymbol}${contribution.adminFee.toLocaleString()}` : `${currencySymbol}0`}
                      </div>
                      {contribution.feeLabel && contribution.adminFee > 0 && (
                        <div className="text-[11px] text-gray-500">{contribution.feeLabel}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-semibold text-emerald-700">{currencySymbol}{contribution.total.toLocaleString()}</div>
                      {contribution.grossAmount > contribution.total && (
                        <div className="text-[11px] text-gray-500">
                          Receipt: {currencySymbol}{contribution.grossAmount.toLocaleString()}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{contribution.date}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <span className={`inline-flex items-center w-fit px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(contribution.status)}`}>
                          {getStatusIcon(contribution.status)}
                          <span className="ml-1 capitalize">{contribution.status}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedReceiptContrib(contribution)}
                          className="inline-flex items-center gap-1 text-left text-xs font-medium text-primary-600 hover:underline"
                        >
                          <FileText className="w-3 h-3" />
                          {contribution.receiptUrl ? 'View Receipt & Fee Breakdown' : 'View Fee Breakdown'}
                        </button>
                        {contribution.rejectionReason && (
                          <span className="text-[11px] text-red-600">{contribution.rejectionReason}</span>
                        )}
                        {allowSelfUpload && (contribution.status === 'pending' || contribution.status === 'rejected') && (
                          <button
                            type="button"
                            onClick={() => {
                              setUploadMonth(contribution.month);
                              setUploadYear(contribution.year);
                              setShowUploadModal(true);
                            }}
                            className="text-left text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            Update / Re-upload
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Contribution Trends</h3>
          
          {/* Chart visualization using CSS bars */}
          <div className="space-y-6">
            {filteredContributions.slice(0, 6).map((contribution, index) => (
              <div key={contribution.id} className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{contribution.period}</span>
                  <span>₦{contribution.total.toLocaleString()}</span>
                </div>
                
                <div className="relative">
                  <div className="w-full bg-gray-200 rounded-full h-6">
                    <div className="flex h-6 rounded-full overflow-hidden">
                      <div 
                        className="bg-primary-500 flex items-center justify-center text-white text-xs font-medium"
                        style={{ width: `${(contribution.savings / contribution.total) * 100}%` }}
                        title={`Savings: ₦${contribution.savings.toLocaleString()}`}
                      >
                        {contribution.savings > 0 && 'S'}
                      </div>
                      <div 
                        className="bg-purple-500 flex items-center justify-center text-white text-xs font-medium"
                        style={{ width: `${(contribution.investment / contribution.total) * 100}%` }}
                        title={`Investment: ₦${contribution.investment.toLocaleString()}`}
                      >
                        {contribution.investment > 0 && 'I'}
                      </div>
                      <div 
                        className="bg-green-500 flex items-center justify-center text-white text-xs font-medium"
                        style={{ width: `${(contribution.targetSaving / contribution.total) * 100}%` }}
                        title={`Target Saving: ₦${contribution.targetSaving.toLocaleString()}`}
                      >
                        {contribution.targetSaving > 0 && 'T'}
                      </div>
                      <div 
                        className="bg-orange-500 flex items-center justify-center text-white text-xs font-medium"
                        style={{ width: `${(contribution.fixedDeposit / contribution.total) * 100}%` }}
                        title={`Fixed Deposit: ₦${contribution.fixedDeposit.toLocaleString()}`}
                      >
                        {contribution.fixedDeposit > 0 && 'F'}
                      </div>
                      <div 
                        className="bg-gray-500 flex items-center justify-center text-white text-xs font-medium"
                        style={{ width: `${(contribution.adminFee / contribution.total) * 100}%` }}
                        title={`Admin Fee: ₦${contribution.adminFee.toLocaleString()}`}
                      >
                        {contribution.adminFee > 0 && 'A'}
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="flex justify-between text-xs text-gray-500">
                  <span>Savings: ₦{contribution.savings.toLocaleString()}</span>
                  <span>Investment: ₦{contribution.investment.toLocaleString()}</span>
                  <span>Target: ₦{contribution.targetSaving.toLocaleString()}</span>
                  <span>Fixed: ₦{contribution.fixedDeposit.toLocaleString()}</span>
                  <span>Admin: ₦{contribution.adminFee.toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
          
          {/* Legend */}
          <div className="mt-6 flex justify-center space-x-6 flex-wrap">
            <div className="flex items-center mb-2">
              <div className="w-4 h-4 bg-primary-500 rounded mr-2"></div>
              <span className="text-sm">Savings</span>
            </div>
            <div className="flex items-center mb-2">
              <div className="w-4 h-4 bg-purple-500 rounded mr-2"></div>
              <span className="text-sm">Investment</span>
            </div>
            <div className="flex items-center mb-2">
              <div className="w-4 h-4 bg-green-500 rounded mr-2"></div>
              <span className="text-sm">Target Saving</span>
            </div>
            <div className="flex items-center mb-2">
              <div className="w-4 h-4 bg-orange-500 rounded mr-2"></div>
              <span className="text-sm">Fixed Deposit</span>
            </div>
            <div className="flex items-center mb-2">
              <div className="w-4 h-4 bg-gray-500 rounded mr-2"></div>
              <span className="text-sm">Admin Fee</span>
            </div>
          </div>
        </div>
      )}

      {showIncreaseModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-lg shadow-lg max-h-[90vh] my-auto overflow-y-auto">
            <div className="p-6 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Request Contribution Increase</h3>
              <button
                onClick={() => setShowIncreaseModal(false)}
                className="p-2 rounded hover:bg-gray-100"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="text-sm text-gray-600">
                Current:{' '}
                <span className="font-medium text-gray-900">₦{Number(commitment?.current_amount || 0).toLocaleString()}</span>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Requested new amount (₦)</label>
                <input
                  type="number"
                  min={0}
                  value={requestedAmount}
                  onChange={(e) => setRequestedAmount(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="e.g., 10000"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Justification / Reason</label>
                <textarea
                  value={memberNote}
                  onChange={(e) => setMemberNote(e.target.value)}
                  rows={4}
                  className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="Explain why you need a higher contribution amount"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Supporting document (optional)</label>
                <input
                  type="file"
                  onChange={(e) => setSupportingDoc(e.target.files?.[0] || null)}
                  className="mt-1 w-full text-sm text-gray-600"
                />
                <p className="mt-1 text-xs text-gray-500">Accepted up to 10MB.</p>
              </div>
            </div>
            <div className="p-6 border-t border-gray-200 flex justify-end gap-2">
              <button
                onClick={() => setShowIncreaseModal(false)}
                className="px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={submitIncreaseRequest}
                disabled={submittingIncrease}
                className={`px-4 py-2 rounded-lg text-white ${
                  submittingIncrease ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary-500 hover:bg-primary-600'
                }`}
              >
                {submittingIncrease ? 'Submitting…' : 'Submit Request'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showUploadModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="p-6 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {existingForSelectedPeriod && existingForSelectedPeriod.status !== 'confirmed'
                    ? 'Update Monthly Savings & Receipt'
                    : 'Upload Monthly Savings & Receipt'}
                </h2>
                <p className="text-xs text-gray-500">
                  Select a month & year, enter your amount, and attach your bank transfer receipt.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleMemberUpload} className="p-6 space-y-4">
              {bankNotice?.enabled && bankNotice?.account_number && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                  <Landmark className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
                  <div className="text-xs text-emerald-900">
                    <div className="font-bold uppercase">{bankNotice.bank_name} — {bankNotice.account_number}</div>
                    {bankNotice.account_name && <div>Account Name: {bankNotice.account_name}</div>}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Month</label>
                  <select
                    value={uploadMonth}
                    onChange={(e) => setUploadMonth(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  >
                    {[
                      'January', 'February', 'March', 'April', 'May', 'June',
                      'July', 'August', 'September', 'October', 'November', 'December'
                    ].map((mName, idx) => (
                      <option key={idx + 1} value={idx + 1}>{mName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Year</label>
                  <select
                    value={uploadYear}
                    onChange={(e) => setUploadYear(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  >
                    {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((yr) => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                </div>
              </div>

              {existingForSelectedPeriod && existingForSelectedPeriod.status === 'confirmed' && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                  This month ({uploadMonth}/{uploadYear}) is already approved and cannot be modified.
                </div>
              )}

              {existingForSelectedPeriod && existingForSelectedPeriod.status !== 'confirmed' && (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800 font-medium">
                  Found an existing <strong>{existingForSelectedPeriod.status}</strong> submission for {uploadMonth}/{uploadYear}. Submitting will update it.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Savings ({currencySymbol}) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={uploadSavings}
                    onChange={(e) => setUploadSavings(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    placeholder="5000"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Investment ({currencySymbol})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={uploadInvestment}
                    onChange={(e) => setUploadInvestment(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Target Saving ({currencySymbol})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={uploadTargetSaving}
                    onChange={(e) => setUploadTargetSaving(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              {/* Live Receipt & Fee Deduction Summary */}
              <div className={`p-3.5 rounded-xl border ${uploadFeeExceedsGross ? 'bg-red-50 border-red-200' : 'bg-emerald-50/70 border-emerald-200'}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-950">
                    Receipt &amp; Fee Deduction Summary
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800">
                    {isFirstContributionUpload ? 'First Contribution' : 'Monthly Contribution'}
                  </span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-gray-700">
                    <span>Bank Receipt / Transfer Amount (Gross):</span>
                    <span className="font-semibold text-gray-900">
                      {currencySymbol}{uploadGrossTotal.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-amber-800">
                    <span>Less: {uploadFeeLabel}:</span>
                    <span className="font-semibold">
                      {uploadApplicableFee > 0 ? `-${currencySymbol}${uploadApplicableFee.toLocaleString()}` : `${currencySymbol}0`}
                    </span>
                  </div>
                  <div className="pt-1.5 mt-1 border-t border-emerald-200 flex justify-between text-sm font-bold text-emerald-900">
                    <span>Net Amount Credited to Account:</span>
                    <span>{currencySymbol}{uploadNetTotal.toLocaleString()}</span>
                  </div>
                </div>

                {uploadNetTotal > 0 && (
                  <div className="mt-2 pt-2 border-t border-emerald-200/70 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-emerald-900">
                    <span>Net Savings: <strong>{currencySymbol}{uploadNetSavings.toLocaleString()}</strong></span>
                    {uploadInvNum > 0 && (
                      <span>Net Investment: <strong>{currencySymbol}{uploadNetInvestment.toLocaleString()}</strong></span>
                    )}
                    {uploadTgtNum > 0 && (
                      <span>Net Target: <strong>{currencySymbol}{uploadNetTarget.toLocaleString()}</strong></span>
                    )}
                  </div>
                )}

                {uploadFeeExceedsGross ? (
                  <p className="mt-2 text-xs font-semibold text-red-700">
                    Your total deposit must exceed {currencySymbol}{uploadApplicableFee.toLocaleString()} to cover the {uploadFeeLabel.toLowerCase()}.
                  </p>
                ) : (
                  <p className="mt-2 text-[11px] text-emerald-800">
                    Upload your bank transfer receipt showing <strong>{currencySymbol}{uploadGrossTotal.toLocaleString()}</strong>. The {uploadFeeLabel.toLowerCase()} ({currencySymbol}{uploadApplicableFee.toLocaleString()}) is automatically deducted upon submission.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Payment Receipt (Image or PDF) {existingForSelectedPeriod?.receiptUrl ? '(optional to keep current)' : '*'}
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setUploadReceipt(e.target.files?.[0] || null)}
                  className="w-full text-sm text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:text-emerald-700 file:font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Notes / Transfer Reference</label>
                <input
                  type="text"
                  value={uploadNotes}
                  onChange={(e) => setUploadNotes(e.target.value)}
                  placeholder="e.g., Zenith Bank transfer ref..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>

              <div className="pt-3 border-t border-gray-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-sm hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingUpload || existingForSelectedPeriod?.status === 'confirmed' || uploadFeeExceedsGross}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-gray-400 text-white text-sm font-semibold"
                >
                  {submittingUpload ? 'Uploading...' : existingForSelectedPeriod ? 'Update Submission' : 'Submit Savings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Contribution Receipt & Fee Deduction Breakdown Modal */}
      {selectedReceiptContrib && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="p-5 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  Contribution Receipt &amp; Fee Breakdown
                </h2>
                <p className="text-xs text-gray-500">
                  Period: {selectedReceiptContrib.period} &bull; Date: {selectedReceiptContrib.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceiptContrib(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2 text-sm">
                <div className="flex justify-between text-gray-700">
                  <span>Bank Transfer / Receipt Amount (Gross)</span>
                  <span className="font-semibold text-gray-900">
                    {currencySymbol}{selectedReceiptContrib.grossAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-amber-800">
                  <span>Less: {selectedReceiptContrib.feeLabel || 'Administrative Fee'}</span>
                  <span className="font-semibold">
                    {selectedReceiptContrib.adminFee > 0
                      ? `-${currencySymbol}${selectedReceiptContrib.adminFee.toLocaleString()}`
                      : `${currencySymbol}0`}
                  </span>
                </div>
                <div className="pt-2 border-t border-emerald-200 flex justify-between font-bold text-emerald-900 text-base">
                  <span>Net Amount Credited</span>
                  <span>{currencySymbol}{selectedReceiptContrib.total.toLocaleString()}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200">
                  <div className="text-[11px] text-gray-500">Net Savings</div>
                  <div className="text-sm font-bold text-gray-900">{currencySymbol}{selectedReceiptContrib.savings.toLocaleString()}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200">
                  <div className="text-[11px] text-gray-500">Net Investment</div>
                  <div className="text-sm font-bold text-gray-900">{currencySymbol}{selectedReceiptContrib.investment.toLocaleString()}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200">
                  <div className="text-[11px] text-gray-500">Target Saving</div>
                  <div className="text-sm font-bold text-gray-900">{currencySymbol}{selectedReceiptContrib.targetSaving.toLocaleString()}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200">
                  <div className="text-[11px] text-gray-500">Fixed Deposit</div>
                  <div className="text-sm font-bold text-gray-900">{currencySymbol}{selectedReceiptContrib.fixedDeposit.toLocaleString()}</div>
                </div>
              </div>

              {selectedReceiptContrib.notes && (
                <div className="text-xs text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-200">
                  <span className="font-semibold text-gray-900">Notes / Reference:</span> {selectedReceiptContrib.notes}
                </div>
              )}

              {selectedReceiptContrib.receiptUrl ? (
                <div className="border border-gray-200 rounded-xl p-3 bg-gray-50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-700">Uploaded Bank Receipt</span>
                    <a
                      href={`${API_URL}${selectedReceiptContrib.receiptUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Full Size
                    </a>
                  </div>
                  {/\.(pdf)$/i.test(selectedReceiptContrib.receiptUrl) ? (
                    <iframe
                      src={`${API_URL}${selectedReceiptContrib.receiptUrl}`}
                      title="Contribution Receipt"
                      className="w-full h-64 rounded border border-gray-200 bg-white"
                    />
                  ) : (
                    <img
                      src={`${API_URL}${selectedReceiptContrib.receiptUrl}`}
                      alt="Contribution Receipt"
                      className="w-full max-h-72 object-contain rounded border border-gray-200 bg-white"
                    />
                  )}
                </div>
              ) : (
                <div className="text-xs text-gray-500 italic text-center py-3 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                  No uploaded bank receipt attached for this record.
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedReceiptContrib(null)}
                  className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
