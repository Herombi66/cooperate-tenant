import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  CreditCard, TrendingUp, Calendar,
  AlertTriangle, CheckCircle, Clock, Target, User, AlertCircle,
  PiggyBank, Banknote, Trophy, Receipt, Eye, Heart, Plus, Info, ChevronDown, ChevronRight, MessageCircle, ExternalLink,
  FileText, Download
} from 'lucide-react';
import { NairaSign } from '../components/Common/NairaSign';
import { useAuth } from '../contexts/AuthContext';
import { useTenant } from '../contexts/TenantContext';
import { DashboardService } from '../services/dashboardService';
import { settingsService, BylawInfo } from '../services/settingsService';
import toast from 'react-hot-toast';
import { useTenantTerminology } from '../utils/tenantTerminology';

const safeMap = <T, R>(value: T[] | null | undefined, mapper: (item: T, index: number) => R): R[] => {
  if (!Array.isArray(value)) return [];
  return value.map(mapper);
};

const toCurrency = (value: number | string | null | undefined, currencyCode: string = 'NGN'): string => {
  const n = typeof value === 'string' ? Number(value) : value;
  const amount = Number.isFinite(n as number) ? (n as number) : 0;
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: currencyCode || 'NGN' }).format(amount);
  } catch {
    return `₦${amount.toLocaleString()}`;
  }
};

interface Contribution {
  id: number;
  type: string;
  amount: number;
  date: string;
  period?: string;
  status: string;
}

interface ProfitShare {
  id?: number;
  period: string;
  amount: number;
  status: string;
  date?: string;
}

interface LoanRepayment {
  id: number;
  date: string;
  amount: number;
  principal: number;
  interest: number;
  balance: number;
  status: string;
  receiptNo: string | null;
}

interface ActiveLoan {
  id: string;
  amount: number;
  paid: number;
  balance: number;
  monthlyPayment: number;
  nextPayment: string;
  paymentsLeft: number;
  startDate: string;
  endDate: string;
  interestRate: number;
  loanType: string;
}

interface MemberDashboardData {
  totalSavings: number;
  totalInvestment: number;
  totalTargetSaving: number;
  targetSavings: number;
  currentLoans: number;
  loanBalance: number;
  totalInvestmentLoans: number;
  totalCashLoans: number;
  totalPaidLoans: number;
  profitEarned: number;
  nextContributionDue: string;
  memberSince: string;
  layyahApplications: number;
  activeLayyahGroups: number;
  pendingInvitations: number;
  recentContributions: Contribution[];
  activeLoan: ActiveLoan | null;
  loanRepayments: LoanRepayment[];
  profitShares: ProfitShare[];
  settings: Record<string, any>;
}

// Animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.6,
      staggerChildren: 0.1
    }
  }
};

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5 }
  },
  hover: {
    y: -2,
    transition: { duration: 0.2 }
  }
};

export const MemberDashboard: React.FC = () => {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const { isFmck, formatLoanType } = useTenantTerminology();
  const navigate = useNavigate();
  const [showLoanRepayments, setShowLoanRepayments] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [memberData, setMemberData] = useState<MemberDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [whatsAppHealth, setWhatsAppHealth] = useState<{ ok: boolean; checked_at: string } | null>(null);

  const FMCK_WHATSAPP_INVITE_URL = 'https://chat.whatsapp.com/GEhZDvBUnqWC3GoScriAYH';
  const DEFAULT_WHATSAPP_INVITE_URL = 'https://chat.whatsapp.com/KLhdr510SRrIipgOkmzfjC';

  const [bylaw, setBylaw] = useState<BylawInfo | null>(null);
  const [downloadingBylaw, setDownloadingBylaw] = useState<boolean>(false);

  const whatsappInviteUrl = isFmck ? FMCK_WHATSAPP_INVITE_URL : DEFAULT_WHATSAPP_INVITE_URL;
  const healthCacheKey = `whatsapp_group_health_${isFmck ? 'fmck' : 'default'}`;

  useEffect(() => {
    fetchDashboardData();
    fetchBylaw();
  }, []);

  const fetchBylaw = async () => {
    try {
      const res = await settingsService.getBylaw();
      if (res && res.success && res.bylaw) {
        setBylaw(res.bylaw);
      }
    } catch (e) {
      console.warn('Notice loading bylaw in dashboard:', e);
    }
  };

  const handleDownloadBylaw = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!bylaw) return;
    try {
      setDownloadingBylaw(true);
      await settingsService.downloadBylawFile(bylaw.filename);
      toast.success('Bylaws download started');
    } catch (err: any) {
      toast.error('Failed to download bylaws');
    } finally {
      setDownloadingBylaw(false);
    }
  };

  useEffect(() => {
    let interval: number | null = null;

    const readCachedHealth = (): { ok: boolean; checked_at: string } | null => {
      try {
        const raw = localStorage.getItem(healthCacheKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as { ok?: boolean; checked_at?: string; expires_at?: number };
        if (!parsed || typeof parsed.ok !== 'boolean' || typeof parsed.checked_at !== 'string') return null;
        if (parsed.expires_at && Date.now() > parsed.expires_at) return null;
        return { ok: parsed.ok, checked_at: parsed.checked_at };
      } catch {
        return null;
      }
    };

    const writeCachedHealth = (payload: { ok: boolean; checked_at: string }) => {
      try {
        localStorage.setItem(
          healthCacheKey,
          JSON.stringify({ ...payload, expires_at: Date.now() + 6 * 60 * 60 * 1000 })
        );
      } catch {}
    };

    const check = async () => {
      const cached = readCachedHealth();
      if (cached) {
        setWhatsAppHealth(cached);
        return;
      }

      try {
        const result = await DashboardService.getWhatsappGroupInviteHealth();
        const next = { ok: Boolean(result.ok), checked_at: result.checked_at || new Date().toISOString() };
        setWhatsAppHealth(next);
        writeCachedHealth(next);
      } catch {
        const next = { ok: false, checked_at: new Date().toISOString() };
        setWhatsAppHealth(next);
        writeCachedHealth(next);
      }
    };

    check();
    interval = window.setInterval(check, 6 * 60 * 60 * 1000);

    return () => {
      if (interval) window.clearInterval(interval);
    };
  }, []);

  const isMobileDevice = () => {
    const ua = navigator.userAgent || '';
    return /Android|iPhone|iPad|iPod/i.test(ua);
  };

  const handleWhatsappInviteClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();

    const logPromise = DashboardService.trackWhatsappGroupInviteClick('member_dashboard');
    const logWithTimeout = Promise.race([logPromise, new Promise((resolve) => setTimeout(resolve, 350))]);

    const mobile = isMobileDevice();

    if (mobile) {
      const win = window.open(whatsappInviteUrl, '_blank', 'noopener,noreferrer');
      await logWithTimeout;
      if (!win) {
        toast.error('Popup blocked. Opening in this tab instead.');
        window.location.assign(whatsappInviteUrl);
        return;
      }
      window.setTimeout(() => {
        toast('If WhatsApp did not open, please install WhatsApp or open the link in your browser.');
      }, 1000);
      return;
    }

    const win = window.open(whatsappInviteUrl, '_blank', 'noopener,noreferrer');
    void logWithTimeout;
    if (!win) {
      toast.error('Popup blocked. Please allow popups or use the link again.');
      window.location.assign(whatsappInviteUrl);
    }
  };

  const fetchDashboardData = async () => {
    const startTime = performance.now();
    try {
      setLoading(true);
      setError(null);
      const data = await DashboardService.getUnifiedData();
      const endTime = performance.now();
      console.log(`Unified Member Dashboard Load Time: ${(endTime - startTime).toFixed(2)}ms`);

      if (data.member) {
        const memberStats = data.member.stats || {};
        const contributions = data.member.recentContributions || [];
        const activeLoan = data.member.activeLoan;
        const loans = data.member.loans || [];
        const realProfitShares = Array.isArray(data.member.profitShares) ? data.member.profitShares : [];

        setMemberData({
          totalSavings: Number(memberStats.totalSavings) || 0,
          totalInvestment: Number(memberStats.totalInvestment) || 0,
          totalTargetSaving: Number(memberStats.totalTargetSaving) || 0,
          targetSavings: Number(memberStats.targetSavings) || 0,
          currentLoans: loans.length,
          loanBalance: Number(memberStats.loanBalance) || 0,
          totalInvestmentLoans: Number(memberStats.totalInvestmentLoans) || 0,
          totalCashLoans: Number(memberStats.totalCashLoans) || 0,
          totalPaidLoans: Number(memberStats.totalPaidLoans) || 0,
          profitEarned: Number(memberStats.profitEarned) || 0,
          nextContributionDue: memberStats.nextContributionDue || '',
          memberSince: memberStats.memberSince || '',
          layyahApplications: Number(memberStats.totalLayyahApplications) || 0,
          activeLayyahGroups: Number(memberStats.activeLayyahGroups) || 0,
          pendingInvitations: Number(memberStats.pendingInvitations) || 0,
          recentContributions: contributions.slice(0, 5).map((contrib: any) => ({
            id: contrib.id,
            type: contrib.contribution_type || (Number(contrib.investment) > 0 && Number(contrib.savings) <= 0 ? 'investment' : 'savings'),
            amount: parseFloat(contrib.total_amount) || 0,
            period: contrib.month && contrib.year ? `${contrib.month}/${contrib.year}` : undefined,
            date: new Date(contrib.contribution_date || contrib.created_at).toLocaleDateString(),
            status: contrib.status === 'approved' ? 'confirmed' : (contrib.status || 'pending')
          })),
          activeLoan: activeLoan ? {
            id: String(activeLoan.id),
            amount: Number(activeLoan.total_repayment || activeLoan.amount_approved) || 0,
            paid: Number(activeLoan.amount_paid) || 0,
            balance: Number(activeLoan.outstanding_balance ?? Math.max(0, (Number(activeLoan.total_repayment || activeLoan.amount_approved) || 0) - (Number(activeLoan.amount_paid) || 0))),
            monthlyPayment: Number(activeLoan.monthly_repayment) || 0,
            nextPayment: activeLoan.next_payment_date || '',
            paymentsLeft: Number(activeLoan.payments_left) || 0,
            startDate: activeLoan.disbursement_date || activeLoan.created_at,
            endDate: activeLoan.end_date || '',
            interestRate: Number(activeLoan.interest_rate) || 0,
            loanType: activeLoan.loan_type
          } : null,
          loanRepayments: [],
          profitShares: realProfitShares.map((ps: any) => ({
            id: ps.id,
            period: ps.period,
            amount: Number(ps.amount) || 0,
            status: ps.status || 'calculated',
            date: ps.date
          })),
          settings: data.member.settings || {}
        });
      } else {
        setError('Invalid dashboard data received');
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setError('Failed to load dashboard data');
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (error || !memberData) {
    return (
      <div className="flex flex-col items-center justify-center min-h-96">
        <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
        <h3 className="text-xl font-semibold text-gray-800 mb-2">Something went wrong</h3>
        <p className="text-gray-600 mb-6">{error || 'Could not load dashboard data'}</p>
        <button 
          onClick={fetchDashboardData}
          className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }

  // Merge Admin Settings from backend unified payload + TenantContext
  const activeSettings: Record<string, any> = {
    ...(tenant?.settings || {}),
    ...(memberData.settings || {})
  };
  const currencyCode = activeSettings.currency_code || 'NGN';
  const formatMoney = (val: number | string | null | undefined) => toCurrency(val, currencyCode);

  const autoDeductRegFee = activeSettings.auto_deduct_registration_fee !== false;
  const registrationFeeAmount = Number(activeSettings.registration_fee ?? 0);
  const autoDeductMonthlyFee = activeSettings.auto_deduct_monthly_admin_fee !== false;
  const monthlyAdminFeeAmount = Number(activeSettings.monthly_admin_fee ?? 0);
  const showLayyahModule = !isFmck && activeSettings.enabled_modules?.layyah !== false;

  const profitFreqLabel = (() => {
    const freq = String(activeSettings.profit_sharing_frequency || 'quarterly').toLowerCase();
    if (freq === 'annual' || freq === 'annually' || freq === 'yearly') return 'Annual Distribution';
    if (freq === 'monthly') return 'Monthly Distribution';
    if (freq === 'semi-annual' || freq === 'biannual') return 'Semi-Annual Distribution';
    return 'Quarterly Distribution';
  })();

  const savingsProgress = memberData.targetSavings > 0
    ? (memberData.totalSavings / memberData.targetSavings) * 100
    : 0;
  const loanProgress = memberData.activeLoan && memberData.activeLoan.amount > 0
    ? ((memberData.activeLoan.amount - memberData.activeLoan.balance) / memberData.activeLoan.amount) * 100
    : 0;

  return (
    <motion.div
      className="p-6"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Welcome Header */}
      <motion.div className="mb-6" variants={cardVariants}>
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.name?.split(' ')[0]}! 👋
        </h1>
        <p className="text-gray-600">Here's your cooperative account overview</p>
      </motion.div>

      {/* Deduction Policy Notice (Driven by Admin Settings) */}
      <motion.div 
        className="bg-primary-50 border-l-4 border-primary-400 mb-6 rounded-r-lg shadow-sm overflow-hidden"
        variants={cardVariants}
      >
        <div 
          className="p-4 flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-primary-100 transition-colors"
          onClick={() => setShowPolicy(!showPolicy)}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <div className="flex items-center">
              <Info className="h-5 w-5 text-primary-500 mr-2.5" />
              <h3 className="text-sm font-semibold text-primary-900">Membership Fee Policy</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2 py-0.5 rounded-full bg-white/90 border border-primary-200 text-primary-900 font-medium">
                Registration Fee:{' '}
                <strong>{autoDeductRegFee && registrationFeeAmount > 0 ? formatMoney(registrationFeeAmount) : 'None'}</strong>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/90 border border-primary-200 text-primary-900 font-medium">
                Monthly Admin Fee:{' '}
                <strong>{autoDeductMonthlyFee && monthlyAdminFeeAmount > 0 ? formatMoney(monthlyAdminFeeAmount) : 'None'}</strong>
              </span>
            </div>
          </div>
          {showPolicy ? (
            <ChevronDown className="h-5 w-5 text-primary-500 shrink-0" />
          ) : (
            <ChevronRight className="h-5 w-5 text-primary-500 shrink-0" />
          )}
        </div>
        
        {showPolicy && (
          <div className="px-4 pb-4 pl-12">
            <div className="text-sm text-primary-800">
              {(!autoDeductRegFee || registrationFeeAmount <= 0) && (!autoDeductMonthlyFee || monthlyAdminFeeAmount <= 0) ? (
                <p>No automatic registration or monthly administrative fee deductions are currently configured by the cooperative.</p>
              ) : (
                <>
                  <p className="mb-1">Current cooperative fee settings configured by the administrator:</p>
                  <ul className="list-disc pl-5 space-y-1">
                    {autoDeductRegFee && registrationFeeAmount > 0 && (
                      <li>
                        <strong>Registration Fee:</strong> {formatMoney(registrationFeeAmount)} (One-time deduction from your first contribution)
                      </li>
                    )}
                    {autoDeductMonthlyFee && monthlyAdminFeeAmount > 0 && (
                      <li>
                        <strong>Monthly Admin Fee:</strong> {formatMoney(monthlyAdminFeeAmount)} (Deducted once per month from your contribution in that month)
                      </li>
                    )}
                  </ul>
                  <p className="mt-2 text-xs text-primary-700">
                    These fees support the operational costs of {activeSettings.cooperative_name || tenant?.name || 'the cooperative'}. You can view all deductions in your contribution receipts and history.
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </motion.div>

      {user?.isDefaultPassword && (
        <motion.div
          className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-6"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="flex">
            <div className="flex-shrink-0">
              <AlertTriangle className="h-5 w-5 text-yellow-400" />
            </div>
            <div className="ml-3">
              <p className="text-sm text-yellow-700">
                You are using the default password. For your security, please{' '}
                <NavLink to="/change-password" className="font-medium underline text-yellow-700 hover:text-yellow-600">
                  change your password
                </NavLink>{' '}
                immediately.
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Quick Stats Cards */}
      <motion.div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6" variants={cardVariants}>
        <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400">
              <PiggyBank className="w-6 h-6" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-muted-foreground">Total Savings</p>
              <p className="text-2xl font-bold text-foreground">{formatMoney(memberData.totalSavings)}</p>
            </div>
          </div>
        </div>
        
        <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-muted-foreground">Investment Base</p>
              <p className="text-2xl font-bold text-foreground">{formatMoney(memberData.totalInvestment)}</p>
            </div>
          </div>
        </div>
        
        <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400">
              <CreditCard className="w-6 h-6" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-muted-foreground">Loan Balance</p>
              <p className="text-2xl font-bold text-foreground">{formatMoney(memberData.loanBalance)}</p>
            </div>
          </div>
        </div>
        
        <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
          <div className="flex items-center">
            <div className="p-3 rounded-lg bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400">
              <Trophy className="w-6 h-6" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-muted-foreground">Profit Earned</p>
              <p className="text-2xl font-bold text-foreground">{formatMoney(memberData.profitEarned)}</p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Cooperative Rules & Eligibility (Live from Admin Settings) */}
      {!isFmck && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Contribution & Savings Rules */}
          <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
            <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center">
              <Target className="w-5 h-5 mr-2 text-primary-600 dark:text-primary-400" />
              Savings &amp; Share Rules
            </h3>
            <div className="space-y-3">
              <div className="flex justify-between items-center p-3 bg-primary-50/50 dark:bg-primary-950/30 border border-primary-100 dark:border-primary-900/40 rounded-lg">
                <span className="text-sm font-medium text-primary-900 dark:text-primary-200">Minimum Monthly Savings</span>
                <span className="font-bold text-primary-900 dark:text-primary-200">
                  {formatMoney(activeSettings.minimum_savings ?? 0)}
                </span>
              </div>
              <div className="flex justify-between items-center p-3 bg-primary-50 dark:bg-primary-950/40 border border-primary-100 dark:border-primary-900/40 rounded-lg">
                <span className="text-sm font-medium text-primary-900 dark:text-primary-200">Minimum Investment / Shares</span>
                <span className="font-bold text-primary-900 dark:text-primary-200">
                  {formatMoney(activeSettings.minimum_investment ?? activeSettings.minimum_shares ?? 0)}
                </span>
              </div>
              <div className="flex justify-between items-center p-3 bg-muted/40 dark:bg-muted/20 border border-border rounded-lg text-sm">
                <span className="text-muted-foreground">Max Savings Withdrawal</span>
                <span className="font-semibold text-foreground">
                  {Number(activeSettings.max_savings_withdrawal_percent ?? 0)}% (after {Number(activeSettings.savings_withdrawal_lock_months ?? 0)} mos)
                </span>
              </div>
            </div>
          </div>

          {/* Loan Eligibility (Live from Admin Settings) */}
          <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
            <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center">
              <CreditCard className="w-5 h-5 mr-2 text-primary-600 dark:text-primary-400" />
              Loan Eligibility
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3 bg-primary-50/40 dark:bg-primary-950/30 rounded-lg border border-primary-100 dark:border-primary-900/40">
                <div className="text-xs text-primary-700 dark:text-primary-300 font-semibold mb-1">Max Cash Loan</div>
                <div className="text-base font-bold text-primary-900 dark:text-primary-100">
                  {formatMoney(activeSettings.max_cash_loan ?? activeSettings.cash_loan_limit ?? 0)}
                </div>
              </div>
              <div className="p-3 bg-primary-50/60 dark:bg-primary-950/40 rounded-lg border border-primary-100 dark:border-primary-900/40">
                <div className="text-xs text-primary-700 dark:text-primary-300 font-semibold mb-1">Max Loan Amount</div>
                <div className="text-base font-bold text-primary-900 dark:text-primary-100">
                  {formatMoney(activeSettings.max_loan_amount ?? activeSettings.venture_loan_limit ?? 0)}
                </div>
              </div>
              <div className="p-3 bg-primary-50/80 dark:bg-primary-950/50 rounded-lg border border-primary-100 dark:border-primary-900/40">
                <div className="text-xs text-primary-700 dark:text-primary-300 font-semibold mb-1">Savings Multiplier</div>
                <div className="text-base font-bold text-primary-900 dark:text-primary-100">
                  {Number(activeSettings.investment_loan_multiplier ?? 0)}×
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>Min. Membership: <strong className="text-foreground">{Number(activeSettings.min_membership_months_for_loan ?? 0)} months</strong></span>
              <span>Guarantors Required: <strong className="text-foreground">{activeSettings.require_guarantors === false ? 'None' : Number(activeSettings.min_guarantors_count ?? 2)}</strong></span>
              <span>Max Active Loans: <strong className="text-foreground">{Number(activeSettings.max_active_loans_per_member ?? 1)}</strong></span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Savings Progress */}
        <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
          <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center">
            <Target className="w-5 h-5 mr-2 text-primary-600 dark:text-primary-400" />
            Savings Target Progress
          </h3>
          {memberData.targetSavings > 0 ? (
            <div className="space-y-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Current: {formatMoney(memberData.totalSavings)}</span>
                <span className="text-muted-foreground">Target: {formatMoney(memberData.targetSavings)}</span>
              </div>
              <div className="w-full bg-muted rounded-full h-4">
                <div 
                  className="bg-primary-600 dark:bg-primary-500 h-4 rounded-full flex items-center justify-center text-white text-xs font-medium"
                  style={{ width: `${Math.min(savingsProgress, 100)}%` }}
                >
                  {savingsProgress.toFixed(1)}%
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                {memberData.totalSavings >= memberData.targetSavings
                  ? 'Congratulations! You have reached your savings target.'
                  : `${formatMoney(memberData.targetSavings - memberData.totalSavings)} remaining to reach your target`}
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between items-center p-3 bg-muted/40 rounded-lg border border-border">
                <span className="text-muted-foreground">Approved Regular Savings</span>
                <span className="font-semibold text-foreground">{formatMoney(memberData.totalSavings)}</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-muted/40 rounded-lg border border-border">
                <span className="text-muted-foreground">Target Savings Contributed</span>
                <span className="font-semibold text-foreground">{formatMoney(memberData.totalTargetSaving)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                No target savings goal is configured on your profile yet.
              </p>
            </div>
          )}
        </div>

        {/* Loan Repayment Progress */}
        {memberData.activeLoan && (
          <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
            <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center">
              <CreditCard className="w-5 h-5 mr-2 text-primary-600 dark:text-primary-400" />
              Loan Repayment Progress
            </h3>
            <div className="space-y-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Paid: {formatMoney(memberData.activeLoan.paid)}</span>
                <span className="text-muted-foreground">Total: {formatMoney(memberData.activeLoan.amount)}</span>
              </div>
              <div className="w-full bg-muted rounded-full h-4">
                <div 
                  className="bg-primary-600 dark:bg-primary-500 h-4 rounded-full flex items-center justify-center text-white text-xs font-medium"
                  style={{ width: `${Math.min(loanProgress, 100)}%` }}
                >
                  {loanProgress.toFixed(1)}%
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Monthly Payment:</span>
                  <p className="font-medium text-foreground">{formatMoney(memberData.activeLoan.monthlyPayment)}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Next Due Date:</span>
                  <p className="font-medium text-foreground">{memberData.activeLoan.nextPayment || '—'}</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Contributions Activity */}
        <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-foreground flex items-center">
              <NairaSign className="w-5 h-5 mr-2 text-primary-600 dark:text-primary-400" />
              CONTRIBUTIONS
            </h3>
            <button
              type="button"
              onClick={() => navigate('/my-contributions')}
              className="text-sm text-primary-600 hover:text-primary-700 dark:text-primary-400 font-medium"
            >
              View All
            </button>
          </div>
          <div className="space-y-3">
            {memberData.recentContributions.length === 0 ? (
              <div className="text-center p-6 bg-muted/20 rounded-lg border border-border">
                <p className="text-sm text-muted-foreground">No contributions recorded yet.</p>
              </div>
            ) : (
              safeMap(memberData.recentContributions, (contribution: Contribution) => (
                <div key={contribution.id} className="flex items-center justify-between p-3 bg-muted/40 dark:bg-muted/20 rounded-lg border border-border">
                  <div className="flex items-center">
                    <div className="w-8 h-8 rounded-full bg-primary-100 dark:bg-primary-950/60 flex items-center justify-center mr-3">
                      <NairaSign className="w-4 h-4 text-primary-700 dark:text-primary-300" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground capitalize">
                        {contribution.type === 'fixed_deposit' ? 'Fixed Deposit' : 
                         contribution.type === 'investment' ? 'Investment Fund' : 
                         contribution.type === 'savings' ? 'Monthly Savings' : contribution.type}
                        {contribution.period ? ` (${contribution.period})` : ''}
                      </p>
                      <p className="text-xs text-muted-foreground">{contribution.date}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-foreground">{formatMoney(contribution.amount)}</p>
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      contribution.status === 'confirmed'
                        ? 'bg-primary-100 text-primary-800 dark:bg-primary-950/60 dark:text-primary-300'
                        : contribution.status === 'rejected'
                          ? 'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-400'
                          : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950/40 dark:text-yellow-400'
                    }`}>
                      {contribution.status === 'confirmed' ? <CheckCircle className="w-3 h-3 inline mr-1" /> : <Clock className="w-3 h-3 inline mr-1" />}
                      {contribution.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Profit Shares */}
        <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-foreground">Recent Profit Shares</h3>
            <button
              type="button"
              onClick={() => navigate('/my-profit-share')}
              className="text-sm text-primary-600 hover:text-primary-700 dark:text-primary-400 font-medium"
            >
              View All
            </button>
          </div>
          <div className="space-y-3">
            {memberData.profitShares.length === 0 ? (
              <div className="text-center p-6 bg-muted/20 rounded-lg border border-border">
                <p className="text-sm text-muted-foreground">No profit share distributions recorded yet.</p>
              </div>
            ) : (
              safeMap(memberData.profitShares, (share: ProfitShare, index: number) => (
                <div key={share.id || index} className="flex items-center justify-between p-3 bg-muted/40 dark:bg-muted/20 rounded-lg border border-border">
                  <div className="flex items-center">
                    <Trophy className="w-4 h-4 text-primary-600 dark:text-primary-400 mr-2" />
                    <div>
                      <p className="text-sm font-medium text-foreground">{share.period}</p>
                      <p className="text-xs text-muted-foreground">{profitFreqLabel}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-foreground">{formatMoney(share.amount)}</p>
                    <span className="text-xs px-2 py-1 rounded-full bg-primary-100 text-primary-800 dark:bg-primary-950/60 dark:text-primary-300 capitalize">
                      <CheckCircle className="w-3 h-3 inline mr-1" />
                      {share.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Loans Activity */}
        <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-foreground flex items-center">
              <CreditCard className="w-5 h-5 mr-2 text-primary-600 dark:text-primary-400" />
              LOANS
            </h3>
            <button
              type="button"
              onClick={() => navigate('/my-loans')}
              className="text-sm text-primary-600 hover:text-primary-700 dark:text-primary-400 font-medium"
            >
              View All Loans
            </button>
          </div>

          <div className="space-y-3">
            {memberData.activeLoan ? (
              <>
                <div className="flex justify-between items-center p-3 bg-muted/40 dark:bg-muted/20 rounded-lg border border-border">
                  <span className="text-sm font-medium text-muted-foreground">Loan disbursed / started:</span>
                  <span className="text-sm font-bold text-foreground">{new Date(memberData.activeLoan.startDate).toLocaleDateString()}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-muted/40 dark:bg-muted/20 rounded-lg border border-border">
                  <span className="text-sm font-medium text-muted-foreground">Total repayable:</span>
                  <span className="text-sm font-bold text-primary-600 dark:text-primary-400">{formatMoney(memberData.activeLoan.amount)}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-primary-50 dark:bg-primary-950/40 rounded-lg border border-primary-100 dark:border-primary-900/40">
                  <span className="text-sm font-medium text-primary-900 dark:text-primary-200">Outstanding balance:</span>
                  <span className="text-lg font-bold text-red-600 dark:text-red-400">{formatMoney(memberData.activeLoan.balance)}</span>
                </div>
              </>
            ) : (
              <div className="text-center p-6 bg-muted/20 rounded-lg border border-border">
                <p className="text-sm text-muted-foreground">No active loans.</p>
              </div>
            )}
          </div>
        </div>

        {/* Layyah Applications (when module enabled) or Official Community Card */}
        {showLayyahModule ? (
          <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-foreground flex items-center">
                <Heart className="w-5 h-5 mr-2 text-primary-600 dark:text-primary-400" />
                Layyah Applications
              </h3>
              <button
                type="button"
                onClick={() => navigate('/my-layyah')}
                className="text-sm text-primary-600 hover:text-primary-700 dark:text-primary-400 font-medium"
              >
                View All
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div className="text-center p-3 bg-primary-50/50 dark:bg-primary-950/30 border border-primary-100 dark:border-primary-900/40 rounded-lg">
                <div className="text-2xl font-bold text-primary-700 dark:text-primary-300">{memberData.layyahApplications}</div>
                <div className="text-sm text-muted-foreground">My Applications</div>
              </div>
              <div className="text-center p-3 bg-primary-50 dark:bg-primary-950/40 border border-primary-100 dark:border-primary-900/40 rounded-lg">
                <div className="text-2xl font-bold text-primary-700 dark:text-primary-300">{memberData.activeLayyahGroups}</div>
                <div className="text-sm text-muted-foreground">Active Groups</div>
              </div>
              <div className="text-center p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-lg">
                <div className="text-2xl font-bold text-amber-700 dark:text-amber-400">{memberData.pendingInvitations}</div>
                <div className="text-sm text-muted-foreground">Pending Requests</div>
              </div>
            </div>

            <div className="flex space-x-3">
              <button
                className="flex-1 flex items-center justify-center space-x-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
                type="button"
                onClick={() => navigate('/my-layyah')}
              >
                <Plus className="w-4 h-4" />
                <span>New Application</span>
              </button>
              <button
                className="flex-1 flex items-center justify-center space-x-2 px-4 py-2 bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/80 transition-colors"
                type="button"
                onClick={() => navigate('/browse-layyah')}
              >
                <Heart className="w-4 h-4" />
                <span>Browse Groups</span>
              </button>
            </div>

            <div className="mt-4">
              <a
                href={whatsappInviteUrl}
                onClick={handleWhatsappInviteClick}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
                aria-label="Join the cooperative WhatsApp group"
                rel="noopener noreferrer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Join WhatsApp Group</span>
                <ExternalLink className="w-4 h-4 opacity-90" />
              </a>
              {whatsAppHealth && !whatsAppHealth.ok && (
                <div className="mt-2 text-xs text-yellow-700 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2">
                  WhatsApp invite link may be unavailable. Last checked: {new Date(whatsAppHealth.checked_at).toLocaleString()}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-foreground flex items-center">
                  <MessageCircle className="w-5 h-5 mr-2 text-primary-600 dark:text-primary-400" />
                  Official Community Group
                </h3>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Join our official WhatsApp group for members of {activeSettings.cooperative_name || tenant?.name || 'the Cooperative'} to receive announcements, updates, and community support.
              </p>
            </div>

            <div className="mt-4">
              <a
                href={whatsappInviteUrl}
                onClick={handleWhatsappInviteClick}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors font-medium shadow-sm"
                aria-label="Join the cooperative WhatsApp group"
                rel="noopener noreferrer"
              >
                <MessageCircle className="w-5 h-5" />
                <span>Join WhatsApp Group</span>
                <ExternalLink className="w-4 h-4 opacity-90" />
              </a>
              {whatsAppHealth && !whatsAppHealth.ok && (
                <div className="mt-2 text-xs text-yellow-700 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2">
                  WhatsApp invite link may be unavailable. Last checked: {new Date(whatsAppHealth.checked_at).toLocaleString()}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Cooperative Bylaws Card */}
      <motion.div className="mt-6" variants={cardVariants}>
        <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary-100 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 flex items-center justify-center flex-shrink-0">
                <FileText className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                  Official Cooperative Bylaws
                </h3>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {bylaw 
                    ? `Official constitution and operating regulations (${bylaw.filename} • ${(bylaw.size / (1024 * 1024)).toFixed(2)} MB)` 
                    : 'Review the official rules, member obligations, and governance constitution.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-shrink-0">
              {bylaw ? (
                <>
                  <button
                    onClick={handleDownloadBylaw}
                    disabled={downloadingBylaw}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium rounded-lg transition-colors shadow-sm disabled:opacity-50"
                  >
                    <Download className={`w-4 h-4 ${downloadingBylaw ? 'animate-bounce' : ''}`} />
                    {downloadingBylaw ? 'Downloading...' : 'Download Bylaws (PDF)'}
                  </button>
                  <button
                    onClick={() => navigate('/bylaws')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-border bg-card hover:bg-muted text-foreground text-sm font-medium rounded-lg transition-colors"
                  >
                    View Document
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <button
                  onClick={() => navigate('/bylaws')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-border bg-card hover:bg-muted text-foreground text-sm font-medium rounded-lg transition-colors"
                >
                  View Bylaws Page
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Loan Repayment Overview */}
      {memberData.activeLoan && (
        <motion.div className="mt-6" variants={cardVariants}>
          <div className="bg-card text-card-foreground border border-border p-6 rounded-xl shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-foreground flex items-center">
                <Receipt className="w-5 h-5 mr-2 text-primary-600 dark:text-primary-400" />
                Loan Repayment Overview
              </h3>
              <button
                type="button"
                onClick={() => navigate('/my-loans')}
                className="text-sm text-primary-600 hover:text-primary-700 dark:text-primary-400 font-medium"
              >
                View Full Details →
              </button>
            </div>

            {/* Loan Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
              <div className="p-4 bg-primary-50/50 dark:bg-primary-950/30 border border-primary-100 dark:border-primary-900/40 rounded-lg">
                <div className="text-sm text-primary-700 dark:text-primary-300">Loan Amount</div>
                <div className="text-xl font-bold text-primary-900 dark:text-primary-100">{formatMoney(memberData.activeLoan.amount)}</div>
              </div>
              <div className="p-4 bg-primary-50 dark:bg-primary-950/40 border border-primary-100 dark:border-primary-900/40 rounded-lg">
                <div className="text-sm text-primary-700 dark:text-primary-300">Amount Paid</div>
                <div className="text-xl font-bold text-primary-900 dark:text-primary-100">{formatMoney(memberData.activeLoan.paid)}</div>
              </div>
              <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-lg">
                <div className="text-sm text-amber-700 dark:text-amber-300">Outstanding</div>
                <div className="text-xl font-bold text-amber-900 dark:text-amber-100">{formatMoney(memberData.activeLoan.balance)}</div>
              </div>
              <div className="p-4 bg-primary-100/50 dark:bg-primary-950/60 border border-primary-200 dark:border-primary-900/50 rounded-lg">
                <div className="text-sm text-primary-700 dark:text-primary-300">Monthly Payment</div>
                <div className="text-xl font-bold text-primary-900 dark:text-primary-100">{formatMoney(memberData.activeLoan.monthlyPayment)}</div>
              </div>
            </div>

            {/* Next Payment Alert */}
            <div className="p-4 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded-lg">
              <div className="flex items-center">
                <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 mr-3" />
                <div>
                  <div className="text-sm font-medium text-amber-900 dark:text-amber-200">Next Payment Due</div>
                  <div className="text-sm text-amber-800 dark:text-amber-300">
                    {formatMoney(memberData.activeLoan.monthlyPayment)} due on {memberData.activeLoan.nextPayment || 'next repayment cycle'}
                  </div>
                  <div className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                    {memberData.activeLoan.paymentsLeft} payment{memberData.activeLoan.paymentsLeft === 1 ? '' : 's'} remaining
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}


    </motion.div>
  );
};
