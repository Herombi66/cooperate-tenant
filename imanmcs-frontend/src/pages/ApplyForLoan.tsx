import React, { useMemo, useState, useEffect } from 'react';
import {
  CreditCard, Upload, User, Calendar,
  FileText, AlertCircle, CheckCircle, Info, Loader, ArrowRight,
  GraduationCap, TrendingUp
} from 'lucide-react';
import { NairaSign } from '../components/Common/NairaSign';
import { useAuth } from '../contexts/AuthContext';
import { useTenant } from '../contexts/TenantContext';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import toast from 'react-hot-toast';
import AgentAgreementModal from '../components/AgentAgreementModal';
import { useTenantTerminology } from '../utils/tenantTerminology';

export type LoanType = 'cash' | 'venture' | 'investment' | 'educational' | 'emergency';

interface MemberData {
  totalInvestment: number;
  totalSavings: number;
  activeLoanBalance: number;
  membershipDuration: number;
  psn: string;
  name: string;
  hasActiveLoan?: boolean;
  existingLoan?: {
    id: string;
    status: string;
    amount_requested: number;
    application_date: string;
  };
}

const ApplyForLoan: React.FC = () => {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const navigate = useNavigate();
  const { isFmck, idLabel, idPlaceholder, loanTypes, formatLoanType } = useTenantTerminology();
  const draftKey = 'loan_application_draft_v1';
  const [loanType, setLoanType] = useState<LoanType>('cash');
  const [memberData, setMemberData] = useState<MemberData | null>(null);
  const [eligibilityData, setEligibilityData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [showValidation, setShowValidation] = useState(false);
  const [grantorValidation, setGrantorValidation] = useState<{
    status: 'idle' | 'loading' | 'valid' | 'invalid';
    memberName?: string;
    qualifyingSavings?: number;
    message?: string;
  }>({ status: 'idle' });
  const minGuarantorsCount = Math.max(1, Number(tenant?.settings?.min_guarantors_count) || 1);
  const requireCoverage = Boolean(tenant?.settings?.require_guarantor_savings_coverage);
  const coveragePct = Number(tenant?.settings?.guarantor_savings_coverage_percent) || 100;
  const requireNinOrBvn = Boolean(tenant?.settings?.require_nin_or_bvn_for_loan);

  const [additionalGuarantors, setAdditionalGuarantors] = useState<Array<{
    psn: string;
    status: 'idle' | 'loading' | 'valid' | 'invalid';
    memberName?: string;
    qualifyingSavings?: number;
    message?: string;
  }>>(() => Array.from({ length: Math.max(0, minGuarantorsCount - 1) }, () => ({ psn: '', status: 'idle' })));

  useEffect(() => {
    setAdditionalGuarantors((prev) => {
      const needed = Math.max(0, minGuarantorsCount - 1);
      if (prev.length >= needed) return prev;
      return [...prev, ...Array.from({ length: needed - prev.length }, () => ({ psn: '', status: 'idle' as const }))];
    });
  }, [minGuarantorsCount]);

  const [nin, setNin] = useState<string>(user?.nin || '');
  const [bvn, setBvn] = useState<string>(user?.bvn || '');
  const isNappsScheme = Boolean(tenant?.settings?.non_interest_school_scheme) || tenant?.id === 'napps-mcs';
  const requiresNappsDuesValidation = isNappsScheme && user?.membershipCategory !== 'non_napps_member';
  const [nappsMembershipId, setNappsMembershipId] = useState<string>('');
  const [nappsValidation, setNappsValidation] = useState<{
    status: 'idle' | 'loading' | 'valid' | 'invalid';
    memberName?: string;
    validationToken?: string;
    message?: string;
  }>({ status: 'idle' });
  const [financingStructure, setFinancingStructure] = useState<string>('Murabaha');
  const [projectCost, setProjectCost] = useState<string>('');

  const [formData, setFormData] = useState({
    amount: '',
    tenure: '3',
    grantorPsn: '',
    purpose: '',
    payslip: null as File | null,
    admissionLetter: null as File | null,
    studentIdCard: null as File | null,
    otherDocs: [] as File[]
  });
  const [showAgentAgreement, setShowAgentAgreement] = useState(false);
  const [submittedLoanId, setSubmittedLoanId] = useState<number | null>(null);
  const [settings, setSettings] = useState<Record<string, any>>({});

  // Fetch real member data on component mount
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          step?: 1 | 2 | 3 | 4;
          loanType?: LoanType;
          formData?: {
            amount?: string;
            tenure?: string;
            grantorPsn?: string;
            purpose?: string;
          };
        };

        if (parsed.loanType) {
          const type = (isFmck && parsed.loanType === 'venture') ? 'investment' : parsed.loanType;
          setLoanType(type);
        }

        if (parsed.step && [1, 2, 3, 4].includes(parsed.step)) {
          setStep(parsed.step);
        }

        if (parsed.formData) {
          setFormData((prev) => ({
            ...prev,
            amount: parsed.formData?.amount ?? prev.amount,
            tenure: parsed.formData?.tenure ?? prev.tenure,
            grantorPsn: parsed.formData?.grantorPsn ?? prev.grantorPsn,
            purpose: parsed.formData?.purpose ?? prev.purpose
          }));
        }
      }
    } catch {}

    fetchMemberData();
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          step,
          loanType,
          formData: {
            amount: formData.amount,
            tenure: formData.tenure,
            grantorPsn: formData.grantorPsn,
            purpose: formData.purpose
          }
        })
      );
    } catch {}
  }, [draftKey, step, loanType, formData.amount, formData.tenure, formData.grantorPsn, formData.purpose]);

  const fetchMemberData = async () => {
    try {
      setLoading(true);

      // Fetch member profile data
      const memberResponse = await api.get('/auth/me');
      const memberInfo = memberResponse.data.user;

      // 1. Fetch exact loan eligibility criteria from backend
      let eligibility: any = null;
      try {
        const eligResponse = await api.get('/loans/eligibility');
        if (eligResponse.data.success && eligResponse.data.data) {
          eligibility = eligResponse.data.data;
          setEligibilityData(eligibility);
        }
      } catch (err) {
        console.warn('Loan eligibility endpoint fallback:', err);
      }

      // 2. Contributions
      let totalSavings = eligibility?.total_savings ?? 0;
      let totalInvestment = eligibility?.total_investment ?? 0;

      if (!eligibility) {
        try {
          const contributionsResponse = await api.get('/contributions', {
            params: { user_id: memberInfo.id, limit: 100 }
          });
          if (contributionsResponse.data.contributions && contributionsResponse.data.contributions.length > 0) {
            contributionsResponse.data.contributions.forEach((contribution: any) => {
              if (contribution.status && contribution.status !== 'approved') return;
              totalSavings += parseFloat(contribution.savings || 0);
              totalInvestment += parseFloat(contribution.investment || 0);
            });
          }
        } catch (e) {}
      }

      // 3. Active loans
      let activeLoanBalance = 0;
      let existingLoanInfo: any = eligibility?.existing_loan || null;

      try {
        const loansResponse = await api.get('/loans', {
          params: { user_id: memberInfo.id, status: 'active' }
        });
        if (loansResponse.data.loans && loansResponse.data.loans.length > 0) {
          activeLoanBalance = loansResponse.data.loans.reduce((total: number, loan: any) =>
            total + parseFloat(loan.amount_approved || 0), 0
          );
          if (!existingLoanInfo) {
            existingLoanInfo = {
              id: loansResponse.data.loans[0].id,
              status: loansResponse.data.loans[0].status,
              amount_requested: loansResponse.data.loans[0].amount_requested,
              application_date: loansResponse.data.loans[0].created_at || loansResponse.data.loans[0].application_date
            };
          }
        }
      } catch (e) {}

      // Calculate membership duration
      const joinDate = new Date(memberInfo.created_at || memberInfo.membershipApplication?.created_at || Date.now());
      const now = new Date();
      const membershipDuration = Math.floor((now.getTime() - joinDate.getTime()) / (1000 * 60 * 60 * 24 * 30.4375));

      const realMemberData: MemberData = {
        totalInvestment,
        totalSavings,
        activeLoanBalance,
        membershipDuration: Math.max(membershipDuration, 1),
        psn: memberInfo.psn || '',
        name: memberInfo.name || '',
        hasActiveLoan: !!existingLoanInfo,
        existingLoan: existingLoanInfo
      };

      setMemberData(realMemberData);
    } catch (error) {
      console.error('Error fetching member data:', error);
      toast.error('Failed to load member data for loan calculations');
    } finally {
      setLoading(false);
    }
  };

  // Cooperative Settings values from tenant context or backend
  const curSymbol = tenant?.settings?.currency_symbol || eligibilityData?.currency_symbol || '₦';
  const cashMaxAbsolute = parseFloat(tenant?.settings?.max_cash_loan ?? eligibilityData?.max_cash_setting ?? 500000);
  const maxLoanOverall = parseFloat(tenant?.settings?.max_loan_amount ?? eligibilityData?.max_loan_setting ?? 1000000);
  const multiplier = parseFloat(tenant?.settings?.investment_loan_multiplier ?? eligibilityData?.multiplier ?? 3);
  const maxEmergencyAbsolute = parseFloat(tenant?.settings?.emergency_loan_limit ?? eligibilityData?.emergency_limit ?? 20000);
  const minMembershipMonths = parseInt(tenant?.settings?.min_membership_months_for_loan ?? eligibilityData?.min_membership_months ?? 6, 10);
  const membershipMonths = eligibilityData?.membership_months ?? memberData?.membershipDuration ?? 0;
  const meetsTenure = eligibilityData?.meets_tenure ?? (membershipMonths >= minMembershipMonths);

  const totalContributions = memberData ? (memberData.totalSavings + memberData.totalInvestment) : 0;
  const totalSavings = memberData ? memberData.totalSavings : 0;
  const totalInvestment = memberData ? memberData.totalInvestment : 0;

  // Base calculation pools
  const cashBase = Math.max(totalSavings, totalContributions * 0.5);
  const maxCashLoan = Math.min(cashMaxAbsolute, Math.round(cashBase * multiplier));

  // In FMCK and general cooperatives: if member has investment use investment, otherwise use savings/contributions
  const investmentBase = totalInvestment > 0 ? totalInvestment : Math.max(totalSavings, totalContributions * 0.5);
  const maxInvestmentLoan = Math.min(maxLoanOverall, Math.round(investmentBase * multiplier));
  const maxVentureLoan = Math.min(maxLoanOverall, Math.round(Math.max(totalSavings, totalContributions * 0.5, totalInvestment) * multiplier));
  const maxEducationalLoan = Math.min(maxLoanOverall, Math.round(investmentBase * multiplier));
  const maxEmergencyLoan = maxEmergencyAbsolute;

  const getMaxLoanForType = (type: LoanType): number => {
    switch (type) {
      case 'cash':
        return maxCashLoan;
      case 'investment':
        return maxInvestmentLoan;
      case 'educational':
        return maxEducationalLoan;
      case 'venture':
        return maxVentureLoan;
      case 'emergency':
        return maxEmergencyLoan;
      default:
        return 0;
    }
  };
  
  const maxTenureMonths = loanType === 'cash' ? 12 : loanType === 'emergency' ? 6 : 24;
  const tenureOptions = useMemo(() => {
    if (loanType === 'cash') return [3, 6, 9, 12];
    if (loanType === 'emergency') return [1, 2, 3, 6];
    return [3, 6, 9, 12, 18, 24];
  }, [loanType]);

  useEffect(() => {
    const currentTenure = parseInt(formData.tenure || '0', 10);
    if (!Number.isFinite(currentTenure) || currentTenure <= 0) return;
    if (currentTenure > maxTenureMonths) {
      setFormData((prev) => ({ ...prev, tenure: String(maxTenureMonths) }));
      toast(`Repayment period adjusted to ${maxTenureMonths} months for this loan type.`, { icon: 'ℹ️' });
    }
  }, [loanType, maxTenureMonths, formData.tenure]);

  const tenureWarning =
    loanType === 'cash'
      ? 'Maximum repayment period for cash loans is 12 months.'
      : loanType === 'emergency'
      ? 'Maximum repayment period for emergency loans is 6 months.'
      : `Maximum repayment period for ${formatLoanType(loanType).toLowerCase()} is 24 months.`;

  const canProceedStep1 = () => {
    const amount = parseFloat(formData.amount || '0');
    const tenure = parseInt(formData.tenure || '0', 10);
    if (!formData.amount || !Number.isFinite(amount) || amount <= 0) return false;
    if (amount < 10000) return false;
    if (!Number.isFinite(tenure) || tenure < 1) return false;
    const maxAllowed = getMaxLoanForType(loanType);
    if (amount > maxAllowed) return false;
    if (tenure > maxTenureMonths) return false;
    return true;
  };

  const canProceedStep2 = () => {
    if (!formData.grantorPsn || formData.grantorPsn.trim().length < 3) return false;
    if (!formData.purpose || formData.purpose.trim().length < 20) return false;
    return true;
  };

  const canProceedStep3 = () => {
    return !!formData.payslip;
  };

  const goNext = async () => {
    setShowValidation(true);
    if (step === 1 && !canProceedStep1()) {
      toast.error('Please complete the loan details correctly before continuing.');
      return;
    }
    if (step === 2 && !canProceedStep2()) {
      toast.error(`Please provide a valid grantor ${idLabel} and a detailed purpose before continuing.`);
      return;
    }
    if (step === 3 && !canProceedStep3()) {
      toast.error('Please upload your recent payslip before continuing.');
      return;
    }

    if (step === 2) {
      const psn = formData.grantorPsn.trim();
      setGrantorValidation({ status: 'loading' });
      const result = await validateGrantor(psn);
      if (!result.isValid) {
        setGrantorValidation({ status: 'invalid', message: result.message || `Invalid guarantor ${idLabel}. Please check and try again.` });
        toast.error(result.message || `Invalid guarantor ${idLabel}. Please check and try again.`);
        return;
      }
      setGrantorValidation({ status: 'valid', memberName: result.memberName, qualifyingSavings: result.qualifyingSavings, message: undefined });

      let totalGSavings = Number(result.qualifyingSavings) || 0;
      const updatedAdditional = [...additionalGuarantors];
      for (let idx = 0; idx < updatedAdditional.length; idx++) {
        const g = updatedAdditional[idx];
        const gPsn = g.psn.trim();
        if (!gPsn) {
          if (idx < minGuarantorsCount - 1) {
            toast.error(`Please enter Guarantor #${idx + 2} ${idLabel}.`);
            return;
          }
          continue;
        }
        if (gPsn.toLowerCase() === formData.grantorPsn.trim().toLowerCase()) {
          toast.error('Please select distinct guarantors.');
          return;
        }
        const gRes = await validateGrantor(gPsn);
        if (!gRes.isValid) {
          updatedAdditional[idx] = { ...g, status: 'invalid', message: gRes.message };
          setAdditionalGuarantors(updatedAdditional);
          toast.error(gRes.message || `Invalid Guarantor #${idx + 2} ${idLabel}`);
          return;
        }
        updatedAdditional[idx] = {
          ...g,
          status: 'valid',
          memberName: gRes.memberName,
          qualifyingSavings: gRes.qualifyingSavings,
          message: undefined
        };
        totalGSavings += Number(gRes.qualifyingSavings) || 0;
      }
      setAdditionalGuarantors(updatedAdditional);

      if (requireCoverage && loanType !== 'emergency') {
        const reqAmount = parseFloat(formData.amount) || 0;
        const requiredCoverage = (reqAmount * coveragePct) / 100;
        const applicantSavings = Number(memberData?.totalSavings ?? eligibilityData?.totals?.savings ?? 0) || 0;
        const cumulativeSavings = applicantSavings + totalGSavings;
        if (cumulativeSavings < requiredCoverage) {
          toast.error(`Cumulative savings (You: ₦${applicantSavings.toLocaleString()} + Guarantors: ₦${totalGSavings.toLocaleString()} = ₦${cumulativeSavings.toLocaleString()}) are less than the required ₦${requiredCoverage.toLocaleString()}. Add another guarantor or reduce the loan amount.`);
          return;
        }
      }

      if (requireNinOrBvn) {
        const hasNin = /^\d{11}$/.test(nin.trim());
        const hasBvn = /^\d{11}$/.test(bvn.trim());
        if (!hasNin && !hasBvn) {
          toast.error('Please enter a valid 11-digit National ID (NIN) or BVN.');
          return;
        }
      }

      if (requiresNappsDuesValidation) {
        if (!nappsMembershipId.trim()) {
          toast.error('Please enter your NAPPS Gombe Membership ID (e.g. NAPPS/GMB/001) to verify your annual dues.');
          return;
        }
        if (nappsValidation.status !== 'valid') {
          const ok = await verifyNappsMembership();
          if (!ok) return;
        }
      }
    }

    setStep((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : prev));
  };

  const verifyNappsMembership = async (): Promise<boolean> => {
    const cleanId = nappsMembershipId.trim();
    if (!cleanId) {
      setNappsValidation({ status: 'invalid', message: 'Please enter your NAPPS Gombe Membership ID (e.g. NAPPS/GMB/001).' });
      toast.error('Please enter your NAPPS Gombe Membership ID.');
      return false;
    }

    setNappsValidation({ status: 'loading' });
    try {
      const res = await api.post('/loans/validate-napps-member', {
        membership_id: cleanId,
        loan_amount: parseFloat(formData.amount) || 0,
        purpose: 'loan_application'
      });
      const data = res.data;
      if (data?.eligible) {
        setNappsValidation({
          status: 'valid',
          memberName: data.member?.full_name || '',
          validationToken: data.validation_token || '',
          message: data.decision_message || 'Active annual dues verified.'
        });
        toast.success(`NAPPS dues verified${data.member?.full_name ? ` for ${data.member.full_name}` : ''}!`);
        return true;
      } else {
        const reason = data?.decision_message || data?.message || 'Annual dues verification failed.';
        setNappsValidation({
          status: 'invalid',
          memberName: data?.member?.full_name || '',
          message: reason
        });
        toast.error(reason);
        return false;
      }
    } catch (err: any) {
      const reason = err?.response?.data?.decision_message || err?.response?.data?.message || 'Unable to verify NAPPS annual dues right now.';
      setNappsValidation({ status: 'invalid', message: reason });
      toast.error(reason);
      return false;
    }
  };

  const goBack = () => setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : prev));

  const handleInputChange = (field: string, value: string) => {
    if (field === 'grantorPsn') {
      setGrantorValidation({ status: 'idle' });
    }
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const validateUpload = (file: File) => {
    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    const maxBytes = 5 * 1024 * 1024;
    if (!allowed.includes(file.type)) {
      toast.error('Invalid file type. Please upload a JPG, PNG, or PDF.');
      return false;
    }
    if (file.size > maxBytes) {
      toast.error('File is too large. Maximum size is 5MB.');
      return false;
    }
    return true;
  };

  const handleFileUpload = (file: File) => {
    if (!validateUpload(file)) return;
    setFormData(prev => ({
      ...prev,
      payslip: file
    }));
  };

  const handleEducationFile = (field: 'admissionLetter' | 'studentIdCard', file: File | null) => {
    if (file && !validateUpload(file)) return;
    setFormData(prev => ({
      ...prev,
      [field]: file
    }));
  };

  const handleOtherDocs = (files: FileList | null) => {
    const next = files ? Array.from(files) : [];
    for (const f of next) {
      if (!validateUpload(f)) return;
    }
    setFormData(prev => ({
      ...prev,
      otherDocs: next
    }));
  };

  const validateGrantor = async (psn: string): Promise<{isValid: boolean, memberName?: string, memberId?: number, qualifyingSavings?: number, message?: string}> => {
    try {
      // Check if grantor PSN exists and is valid
      const response = await api.get('/members/validate-grantor', {
        params: { psn: psn.trim() }
      });

      if (response.data.success) {
        return {
          isValid: true,
          memberName: response.data.member.name,
          memberId: response.data.member.id,
          qualifyingSavings: Number(response.data.member.qualifying_savings) || 0
        };
      }

      return { isValid: false, message: response.data?.message || 'Invalid guarantor PSN.' };
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        'Unable to validate guarantor right now. Please check your connection and try again.';
      console.error('Grantor validation error:', error);
      return { isValid: false, message };
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowValidation(true);

    console.log('Loan application submission started...');

    // Step 1: Validate loan amount
    const amount = parseFloat(formData.amount);

    if (!formData.amount || amount <= 0) {
      toast.error('Please enter a valid loan amount');
      return;
    }

    const maxAllowed = getMaxLoanForType(loanType);
    if (amount > maxAllowed) {
      toast.error(`You are exceeding your limit for ${formatLoanType(loanType)}. Maximum allowed is ₦${maxAllowed.toLocaleString()}`);
      return;
    }

    if (amount < 10000) {
      toast.error('Minimum loan amount is ₦10,000');
      return;
    }

    // Step 2: Validate grantor ID
    if (!formData.grantorPsn || !formData.grantorPsn.trim()) {
      toast.error(`Please enter grantor ${idLabel}`);
      return;
    }

    if (formData.grantorPsn.trim().length < 3) {
      toast.error(`Please enter a valid ${idLabel}`);
      return;
    }

    // Check if user is trying to be their own grantor
    if (user?.psn && formData.grantorPsn.trim().toLowerCase() === user.psn.toLowerCase()) {
      toast.error('You cannot be your own grantor');
      return;
    }

    // Validate grantor exists
    toast.loading(`Validating grantor ${idLabel}...`);
    const grantorValidation = await validateGrantor(formData.grantorPsn.trim());

    if (!grantorValidation.isValid) {
      toast.dismiss();
      toast.error(`Invalid grantor ${idLabel}. Please check and try again.`);
      return;
    }

    toast.dismiss();
    toast.success(`Found grantor: ${grantorValidation.memberName}`);

    // Step 3: Validate loan purpose
    if (!formData.purpose || !formData.purpose.trim()) {
      toast.error('Please provide a detailed loan purpose');
      return;
    }

    if (formData.purpose.trim().length < 20) {
      toast.error('Please provide a more detailed purpose (at least 20 characters)');
      return;
    }

    // Step 4: Validate repayment tenure
    const tenure = parseInt(formData.tenure);
    if (loanType === 'emergency' && (tenure < 1 || tenure > 6)) {
      toast.error('Repayment period must be between 1 and 6 months');
      return;
    } else if (loanType === 'cash' && (tenure < 1 || tenure > 12)) {
      toast.error('Repayment period must be between 1 and 12 months');
      return;
    } else if (tenure < 1 || tenure > 24) {
      toast.error('Repayment period must be between 1 and 24 months');
      return;
    }

    // Step 5: Calculate and validate monthly payment
    let totalRepayment = amount;
    if (loanType === 'venture') {
      totalRepayment = amount * 1.05; // 5% interest
    }
    const monthlyPayment = totalRepayment / tenure;
    if (monthlyPayment > 100000) { // Assuming max affordable monthly payment
      toast.error(`Monthly payment (₦${monthlyPayment.toLocaleString()}) exceeds maximum affordable amount`);
      return;
    }

    if (!formData.payslip) {
      toast.error('Please upload your recent payslip');
      return;
    }

    // Step 6: Submit loan application
    try {
      toast.loading('Submitting loan application...');

      const allGuarantorPsns = [
        formData.grantorPsn.trim(),
        ...additionalGuarantors.map((g) => g.psn.trim()).filter(Boolean)
      ].filter(Boolean);

      const payload = new FormData();
      payload.append('loan_type', loanType);
      payload.append('amount_requested', amount.toString());
      payload.append('repayment_period_months', tenure.toString());
      payload.append('purpose', formData.purpose.trim());
      payload.append('guarantor_psn', formData.grantorPsn.trim());
      payload.append('guarantor_psns', JSON.stringify(allGuarantorPsns));
      const allGuarantorNames = [
        grantorValidation.memberName,
        ...additionalGuarantors.map((g) => g.memberName).filter(Boolean)
      ].filter(Boolean);
      payload.append('guarantor_name', allGuarantorNames.join(', ') || 'Cooperative Member');
      payload.append('guarantor_phone', '000-000-0000');
      payload.append('guarantor_relationship', 'Cooperative Member');
      if (nin.trim()) payload.append('nin', nin.trim());
      if (bvn.trim()) payload.append('bvn', bvn.trim());
      if (nappsMembershipId.trim()) {
        payload.append('napps_membership_id', nappsMembershipId.trim());
      }
      if (nappsValidation.validationToken) {
        payload.append('napps_validation_token', nappsValidation.validationToken);
      }
      if (isNappsScheme) {
        const selectedOption = loanTypes.find((lt) => lt.id === loanType);
        if (selectedOption?.productKey) {
          payload.append('napps_loan_product', selectedOption.productKey);
        }
        if (loanType === 'educational') {
          payload.append('financing_scheme', 'non_interest_school_project');
          payload.append('financing_structure', financingStructure);
          if (projectCost.trim()) payload.append('project_cost', projectCost.trim());
        }
      }
      payload.append(
        'notes',
        `Grantor PSN: ${formData.grantorPsn.trim()} | Member: ${grantorValidation.memberName} | Monthly Payment: ₦${Math.round(monthlyPayment).toLocaleString()}`
      );
      payload.append('payslip', formData.payslip);

      if (loanType === 'educational') {
        if (formData.admissionLetter) payload.append('admission_letter', formData.admissionLetter);
        if (formData.studentIdCard) payload.append('student_id_card', formData.studentIdCard);
        for (const f of formData.otherDocs) payload.append('education_other', f);
      }

      const response = await api.post('/loans', payload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      toast.dismiss();

      try {
        sessionStorage.removeItem(draftKey);
      } catch {}

      // Reset form on success
      setFormData({
        amount: '',
        tenure: '6',
        grantorPsn: '',
        purpose: '',
        payslip: null as File | null,
        admissionLetter: null as File | null,
        studentIdCard: null as File | null,
        otherDocs: []
      });
      setGrantorValidation({ status: 'idle' });
      setStep(1);
      setShowValidation(false);

      // Show success message
      toast.success(
        `🎉 Loan application submitted successfully!\n\nLoan ID: ${response.data.loan.id}\n\nAmount: ₦${amount.toLocaleString()}\nMonthly Payment: ₦${Math.round(monthlyPayment).toLocaleString()}\n\nGrantor: ${grantorValidation.memberName} (${formData.grantorPsn.trim()})\n\nThe grantor will be notified to approve your request.`,
        { duration: 10000 }
      );

      console.log('Loan application submitted successfully:', response.data);

      if (loanType === 'investment') {
        setSubmittedLoanId(response.data.loan.id);
        setShowAgentAgreement(true);
      } else {
        navigate('/my-loans');
      }

    } catch (error: any) {
      toast.dismiss();
      console.error('Loan application error:', error);

      const errorData = error.response?.data;
      if (errorData?.existing_loan) {
        // User already has an active loan - show detailed information
        const existingLoan = errorData.existing_loan;
        const statusText = existingLoan.status.replace('_', ' ').toUpperCase();

        toast.error(
          `You already have an active loan application!\n\n` +
          `Loan ID: ${existingLoan.id}\n` +
          `Status: ${statusText}\n` +
          `Amount: ₦${existingLoan.amount_requested.toLocaleString()}\n` +
          `Applied: ${new Date(existingLoan.application_date).toLocaleDateString()}\n\n` +
          `You can only apply for a new loan after your current loan is fully paid off.`,
          { duration: 8000 }
        );
      } else {
        const message = errorData?.message || 'Failed to submit loan application';
        toast.error(message);
      }
    }
  };

  const calculateMonthlyPayment = () => {
    const amount = parseFloat(formData.amount) || 0;
    const tenure = parseInt(formData.tenure) || 1;
    let totalRepayment = amount;
    if (loanType === 'venture') {
      totalRepayment = amount * 1.05;
    }
    return totalRepayment / tenure;
  };

  const eligibilityPreview = useMemo(() => {
    const amount = parseFloat(formData.amount || '0') || 0;
    const tenure = parseInt(formData.tenure || '0', 10) || 0;
    const investment = memberData?.totalInvestment || 0;
    const savings = memberData?.totalSavings || 0;
    const months = memberData?.membershipDuration || 1;
    const flags: string[] = [];

    if (months < 3) flags.push('New member');
    if (!formData.payslip) flags.push('Payslip required');
    if (loanType === 'cash' && amount > 500000) flags.push('High cash amount');
    if (loanType === 'venture' && investment > 0 && amount > maxVentureLoan) flags.push('High amount vs investment');
    if ((investment + savings) < 5000) flags.push('Low contribution history');
    if (loanType === 'venture' && tenure > 24) flags.push('Tenure must be ≤ 24 months');
    if (loanType === 'cash' && tenure > 12) flags.push('Tenure must be ≤ 12 months');
    if (loanType === 'emergency' && tenure > 6) flags.push('Tenure must be ≤ 6 months');

    const score = Math.max(
      300,
      Math.min(
        850,
        Math.round(
          380 +
            Math.min(250, months * 10) +
            Math.min(150, (investment + savings) / 10000 * 10) +
            (flags.length === 0 ? 70 : 0) -
            flags.length * 15
        )
      )
    );

    return { score, flags };
  }, [formData.amount, formData.tenure, formData.payslip, loanType, memberData]);

  if (loading && !memberData) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] p-6">
        <Loader className="w-10 h-10 text-primary-500 animate-spin mb-4" />
        <p className="text-gray-600 font-medium">Loading loan application details...</p>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <div className="relative overflow-hidden rounded-xl border border-iman-gold-light/60 bg-gradient-to-br from-white to-primary-50 p-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 loan-stripe" aria-hidden="true" />
          <div className="pointer-events-none absolute -left-24 -top-24 h-56 w-56 rounded-full bg-iman-gold-light/40 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-24 -bottom-24 h-56 w-56 rounded-full bg-primary-200/40 blur-3xl" aria-hidden="true" />

          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold text-gray-900">Apply for Loan</h1>
            <p className="text-gray-700">
              Submit your loan application with required documents
            </p>
          </div>
          <span className="sr-only">Decorative brand stripe</span>
        </div>
      </div>

      <div className="mb-6">
        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-sm font-semibold text-gray-900">Application progress</div>
            <div className="flex items-center gap-2" aria-label="Loan application steps">
              {[
                { n: 1, label: 'Loan details' },
                { n: 2, label: 'Purpose & grantor' },
                { n: 3, label: 'Documents' },
                { n: 4, label: 'Review' }
              ].map((s, idx) => {
                const isActive = step === s.n;
                const isDone = step > s.n;
                return (
                  <div key={s.n} className="flex items-center">
                    <div
                      className={[
                        'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border',
                        isDone ? 'bg-primary-500 text-white border-primary-500' : isActive ? 'bg-primary-50 text-primary-700 border-primary-300' : 'bg-white text-gray-500 border-gray-200'
                      ].join(' ')}
                      aria-current={isActive ? 'step' : undefined}
                    >
                      {isDone ? <CheckCircle className="w-4 h-4" aria-hidden="true" /> : s.n}
                    </div>
                    {idx < 3 && <div className="w-10 h-px bg-gray-200 mx-2" aria-hidden="true" />}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-2 text-xs text-gray-600">
            Step {step} of 4: {step === 1 ? 'Choose product, amount, and repayment period' : step === 2 ? 'Provide purpose and grantor' : step === 3 ? 'Upload documents securely' : 'Confirm and submit'}
          </div>
        </div>
      </div>

      {/* Active Loan Warning */}
      {memberData?.hasActiveLoan && memberData?.existingLoan && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 mb-6">
          <div className="flex items-start">
            <AlertCircle className="w-6 h-6 text-red-600 mr-3 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-red-900 mb-2">Active Loan Detected</h3>
              <p className="text-red-800 mb-3">
                You currently have an active loan application and cannot apply for a new loan until it is fully paid off.
              </p>
              <div className="bg-white rounded-lg p-4 border border-red-200">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="font-medium text-gray-700">Loan ID:</span>
                    <p className="text-gray-900">{memberData.existingLoan.id}</p>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Status:</span>
                    <p className="text-gray-900 capitalize">{memberData.existingLoan.status.replace('_', ' ')}</p>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Amount:</span>
                    <p className="text-gray-900">₦{memberData.existingLoan.amount_requested.toLocaleString()}</p>
                  </div>
                  <div className="md:col-span-3">
                    <span className="font-medium text-gray-700">Applied Date:</span>
                    <p className="text-gray-900">{new Date(memberData.existingLoan.application_date).toLocaleDateString()}</p>
                  </div>
                </div>
              </div>
              <p className="text-red-700 text-sm mt-3">
                Please complete your current loan before applying for a new one. Contact the cooperative administration if you need assistance.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Agent Agreement Modal */}
      <AgentAgreementModal
        isOpen={showAgentAgreement}
        onClose={() => setShowAgentAgreement(false)}
        loanId={submittedLoanId || 0}
        onSuccess={() => navigate('/my-loans')}
      />

      {/* Loan Eligibility Summary */}
      <div className="bg-primary-50/70 p-6 rounded-xl mb-6 border border-primary-200 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h3 className="text-lg font-bold text-primary-950 flex items-center">
            <Info className="w-5 h-5 mr-2 text-primary-700" />
            Your Loan Eligibility
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {eligibilityData?.membership_months !== undefined && (
              <span className={`px-2.5 py-1 rounded-full font-semibold border ${
                meetsTenure 
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}>
                Tenure: {eligibilityData.membership_months} mos {meetsTenure ? '✓' : `(min ${minMembershipMonths} mos)`}
              </span>
            )}
            {memberData && (
              <span className="px-2.5 py-1 rounded-full bg-white text-gray-700 font-semibold border border-gray-200 shadow-2xs">
                Savings: {curSymbol}{memberData.totalSavings.toLocaleString()}
              </span>
            )}
            {memberData?.hasActiveLoan && (
              <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-800 font-bold border border-red-200">
                Active Loan Running
              </span>
            )}
          </div>
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-${Math.min(loanTypes.length, 4)} gap-4`}>
          {loanTypes.map((lt) => {
            const limit = getMaxLoanForType(lt.id as LoanType);
            const colorClass = lt.id === 'cash' ? 'text-green-700' : lt.id === 'emergency' ? 'text-red-700' : lt.id === 'educational' ? 'text-indigo-700' : 'text-purple-700';
            let subtitle = '';
            let criteriaText = '';

            if (lt.id === 'cash') {
              subtitle = `Max ${curSymbol}${cashMaxAbsolute.toLocaleString()} (${multiplier}x total savings)`;
              criteriaText = `${multiplier}x approved savings`;
            } else if (lt.id === 'venture') {
              subtitle = `Max ${curSymbol}${maxLoanOverall.toLocaleString()} (${multiplier}x contribution)`;
              criteriaText = `${multiplier}x approved contribution`;
            } else if (lt.id === 'investment') {
              subtitle = `Max ${curSymbol}${maxLoanOverall.toLocaleString()} (${multiplier}x savings/investment)`;
              criteriaText = `${multiplier}x approved savings / investment`;
            } else if (lt.id === 'educational') {
              subtitle = `Max ${curSymbol}${maxLoanOverall.toLocaleString()} (${multiplier}x savings/investment)`;
              criteriaText = `${multiplier}x approved savings / investment`;
            } else if (lt.id === 'emergency') {
              subtitle = `Max ${curSymbol}${maxEmergencyAbsolute.toLocaleString()} for emergencies.`;
              criteriaText = 'Emergency medical/family relief';
            }

            return (
              <div key={lt.id} className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <h4 className="font-bold text-gray-900 text-sm">{formatLoanType(lt.id)}</h4>
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                      {lt.id === 'emergency' ? 'Emergency' : `${multiplier}x Multiplier`}
                    </span>
                  </div>
                  <p className={`text-2xl font-black ${colorClass}`}>
                    {curSymbol}{limit.toLocaleString()}
                  </p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-800">{subtitle}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">{criteriaText}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Application Form */}
        <div className="lg:col-span-2">
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-lg font-semibold text-gray-900 mb-6">Loan Application Form</h3>
            
            <form onSubmit={handleSubmit} className="space-y-6">
              {step === 1 && (
                <div className="space-y-6" aria-label="Step 1: Loan details">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-3">Loan Type *</label>
                    <div className={`grid grid-cols-1 sm:grid-cols-2 ${loanTypes.length >= 5 ? 'lg:grid-cols-3' : 'md:grid-cols-' + Math.min(loanTypes.length, 4)} gap-4`}>
                      {loanTypes.map((lt) => {
                        const isSelected = loanType === lt.id;
                        const limit = getMaxLoanForType(lt.id as LoanType);
                        const maxMonths = lt.id === 'cash' ? 12 : lt.id === 'emergency' ? 6 : 24;
                        return (
                          <button
                            key={lt.id}
                            type="button"
                            onClick={() => setLoanType(lt.id as LoanType)}
                            className={`p-4 border-2 rounded-lg text-left cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                              isSelected ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-gray-300'
                            }`}
                            aria-pressed={isSelected}
                          >
                            <div className="flex items-center">
                              {lt.id === 'cash' && <NairaSign className="w-6 h-6 text-green-500 mr-3 flex-shrink-0" aria-hidden="true" />}
                              {lt.id === 'venture' && <CreditCard className="w-6 h-6 text-purple-500 mr-3 flex-shrink-0" aria-hidden="true" />}
                              {lt.id === 'investment' && <TrendingUp className="w-6 h-6 text-blue-500 mr-3 flex-shrink-0" aria-hidden="true" />}
                              {lt.id === 'educational' && <GraduationCap className="w-6 h-6 text-indigo-500 mr-3 flex-shrink-0" aria-hidden="true" />}
                              {lt.id === 'emergency' && <AlertCircle className="w-6 h-6 text-red-500 mr-3 flex-shrink-0" aria-hidden="true" />}
                              <div>
                                <h4 className="font-medium text-gray-900">{formatLoanType(lt.id)}</h4>
                                <p className="text-sm text-gray-600">Up to {curSymbol}{limit.toLocaleString()} • max {maxMonths}m</p>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isNappsScheme && loanType === 'educational' && (
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-semibold text-emerald-900">
                            Article 22 — Non-Interest School Project Financing Scheme
                          </h4>
                          <p className="text-xs text-emerald-700 mt-0.5">
                            0% conventional interest; managed under Sharia-compliant financing principles separate from conventional loan pools.
                          </p>
                        </div>
                        <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">
                          0% Interest
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-emerald-900 mb-1">
                            Financing Structure (Art. 22) *
                          </label>
                          <select
                            value={financingStructure}
                            onChange={(e) => setFinancingStructure(e.target.value)}
                            className="w-full border border-emerald-300 bg-white rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
                          >
                            <option value="Murabaha">Murabaha (Cost-Plus Asset Financing)</option>
                            <option value="Mudarabah">Mudarabah (Profit-Sharing Partnership)</option>
                            <option value="Musharakah">Musharakah (Joint Venture)</option>
                            <option value="Ijara">Ijara (Equipment / Facility Leasing)</option>
                            <option value="Istisna">Istisna (School Construction / Manufacturing)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-emerald-900 mb-1">
                            Estimated Total Project Cost ({curSymbol})
                          </label>
                          <input
                            type="number"
                            min="1000"
                            value={projectCost}
                            onChange={(e) => setProjectCost(e.target.value)}
                            placeholder="e.g. 500000"
                            className="w-full border border-emerald-300 bg-white rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Loan Amount ({curSymbol}) *</label>
                      <input
                        type="number"
                        required
                        min="1000"
                        max={getMaxLoanForType(loanType)}
                        value={formData.amount}
                        onChange={(e) => handleInputChange('amount', e.target.value)}
                        className={[
                          'w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent',
                          showValidation && !formData.amount ? 'border-red-300' : 'border-gray-300'
                        ].join(' ')}
                        placeholder="Enter loan amount"
                        aria-invalid={showValidation && !formData.amount}
                      />
                      <p className="text-xs text-gray-500 mt-1">
                        Maximum: {curSymbol}{getMaxLoanForType(loanType).toLocaleString()}
                      </p>
                      {showValidation &&
                        (() => {
                          const amount = parseFloat(formData.amount || '0');
                          const maxAllowed = getMaxLoanForType(loanType);
                          if (!formData.amount) return <p className="mt-1 text-sm text-red-600">Loan amount is required.</p>;
                          if (!Number.isFinite(amount) || amount <= 0) return <p className="mt-1 text-sm text-red-600">Enter a valid loan amount.</p>;
                          if (amount < 10000) return <p className="mt-1 text-sm text-red-600">Minimum loan amount is {curSymbol}10,000.</p>;
                          if (amount > maxAllowed) return <p className="mt-1 text-sm text-red-600">Amount exceeds the maximum for this loan type.</p>;
                          return null;
                        })()}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Repayment Period *</label>
                      <select
                        required
                        value={formData.tenure}
                        onChange={(e) => handleInputChange('tenure', e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        aria-describedby="tenure-hint"
                      >
                        {tenureOptions.map((m) => (
                          <option key={m} value={String(m)}>{m} months</option>
                        ))}
                      </select>
                      <div id="tenure-hint" className="mt-1 text-xs text-gray-600">
                        {tenureWarning}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={goNext}
                      disabled={!canProceedStep1()}
                      className="inline-flex items-center justify-center px-5 py-2.5 bg-primary-500 text-white rounded-lg hover:bg-primary-600 font-medium w-full sm:w-auto disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Next
                      <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-6" aria-label="Step 2: Purpose and grantor">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      {minGuarantorsCount > 1 ? `Guarantor #1 ${idLabel} *` : `Grantor ${idLabel} *`}
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.grantorPsn}
                      onChange={(e) => handleInputChange('grantorPsn', e.target.value)}
                      onBlur={async () => {
                        const psn = formData.grantorPsn.trim();
                        if (!psn || psn.length < 3) return;
                        setGrantorValidation({ status: 'loading' });
                        const result = await validateGrantor(psn);
                        if (!result.isValid) {
                          setGrantorValidation({ status: 'invalid', message: result.message || `Invalid guarantor ${idLabel}. Please check and try again.` });
                          return;
                        }
                        setGrantorValidation({ status: 'valid', memberName: result.memberName, qualifyingSavings: result.qualifyingSavings, message: undefined });
                      }}
                      className={[
                        'w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent',
                        showValidation && (!formData.grantorPsn || formData.grantorPsn.trim().length < 3) ? 'border-red-300' : 'border-gray-300'
                      ].join(' ')}
                      placeholder={`Enter guarantor's ${idLabel}`}
                      aria-invalid={showValidation && (!formData.grantorPsn || formData.grantorPsn.trim().length < 3)}
                    />
                    <p className="text-sm text-gray-500 mt-1">{idLabel} of the cooperative member who will guarantee your loan.</p>
                    {showValidation && (!formData.grantorPsn || formData.grantorPsn.trim().length < 3) && (
                      <p className="mt-1 text-sm text-red-600">Grantor {idLabel} is required.</p>
                    )}
                    {grantorValidation.status === 'loading' && (
                      <p className="mt-1 text-sm text-gray-600">Validating guarantor {idLabel}…</p>
                    )}
                    {grantorValidation.status === 'valid' && (
                      <p className="mt-1 text-sm text-green-700">
                        Guarantor found: {grantorValidation.memberName || 'Cooperative member'}
                        {typeof grantorValidation.qualifyingSavings === 'number' && (
                          <span className="ml-2 font-semibold">(Qualifying Savings: ₦{grantorValidation.qualifyingSavings.toLocaleString()})</span>
                        )}
                      </p>
                    )}
                    {grantorValidation.status === 'invalid' && (
                      <p className="mt-1 text-sm text-red-600">{grantorValidation.message || `Invalid guarantor ${idLabel}. Please check and try again.`}</p>
                    )}
                  </div>

                  {/* Additional Guarantors (e.g. 2nd guarantor or extra guarantors for savings coverage) */}
                  {additionalGuarantors.map((g, idx) => (
                    <div key={idx} className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-sm font-medium text-gray-700">
                          Guarantor #{idx + 2} {idLabel} {idx < minGuarantorsCount - 1 ? '*' : '(Optional)'}
                        </label>
                        {idx >= minGuarantorsCount - 1 && (
                          <button
                            type="button"
                            onClick={() => setAdditionalGuarantors((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-xs text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        required={idx < minGuarantorsCount - 1}
                        value={g.psn}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAdditionalGuarantors((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, psn: val, status: 'idle' } : item))
                          );
                        }}
                        onBlur={async () => {
                          const psn = g.psn.trim();
                          if (!psn || psn.length < 3) return;
                          setAdditionalGuarantors((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, status: 'loading' } : item))
                          );
                          const res = await validateGrantor(psn);
                          setAdditionalGuarantors((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? res.isValid
                                  ? { ...item, status: 'valid', memberName: res.memberName, qualifyingSavings: res.qualifyingSavings, message: undefined }
                                  : { ...item, status: 'invalid', message: res.message }
                                : item
                            )
                          );
                        }}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        placeholder={`Enter Guarantor #${idx + 2} ${idLabel}`}
                      />
                      {g.status === 'loading' && <p className="text-xs text-gray-600">Validating…</p>}
                      {g.status === 'valid' && (
                        <p className="text-xs text-green-700">
                          Guarantor found: {g.memberName}
                          {typeof g.qualifyingSavings === 'number' && (
                            <span className="ml-2 font-semibold">(Qualifying Savings: ₦{g.qualifyingSavings.toLocaleString()})</span>
                          )}
                        </p>
                      )}
                      {g.status === 'invalid' && <p className="text-xs text-red-600">{g.message || 'Invalid guarantor'}</p>}
                    </div>
                  ))}

                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setAdditionalGuarantors((prev) => [...prev, { psn: '', status: 'idle' }])}
                      className="text-xs font-semibold text-primary-600 hover:underline"
                    >
                      + Add Another Guarantor
                    </button>

                    {requireCoverage && loanType !== 'emergency' && (() => {
                      const applicantSavings = Number(memberData?.totalSavings ?? eligibilityData?.totals?.savings ?? 0) || 0;
                      const totalGSavings =
                        (grantorValidation.status === 'valid' ? (grantorValidation.qualifyingSavings || 0) : 0) +
                        additionalGuarantors.reduce((sum, g) => sum + (g.status === 'valid' ? (g.qualifyingSavings || 0) : 0), 0);
                      const cumulativeSavings = applicantSavings + totalGSavings;
                      const reqCoverage = ((parseFloat(formData.amount) || 0) * coveragePct) / 100;
                      const ok = cumulativeSavings >= reqCoverage;
                      return (
                        <div className={`text-xs font-semibold px-3 py-1.5 rounded-lg border ${ok ? 'bg-green-50 border-green-200 text-green-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                          Cumulative Savings (You: ₦{applicantSavings.toLocaleString()} + Guarantors: ₦{totalGSavings.toLocaleString()}): ₦{cumulativeSavings.toLocaleString()} / Required ({coveragePct}%): ₦{reqCoverage.toLocaleString()}
                        </div>
                      );
                    })()}
                  </div>

                  {/* NAPPS Gombe Annual Dues Portal Verification */}
                  {requiresNappsDuesValidation && (
                    <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h4 className="text-sm font-semibold text-emerald-900">
                            NAPPS Gombe Annual Dues Verification *
                          </h4>
                          <p className="text-xs text-emerald-800 mt-0.5">
                            Enter your NAPPS Gombe Membership ID to verify your active annual dues payment with the NAPPS Gombe portal before submitting your loan application.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={nappsMembershipId}
                          onChange={(e) => {
                            setNappsMembershipId(e.target.value);
                            setNappsValidation({ status: 'idle' });
                          }}
                          className="flex-1 border border-emerald-300 rounded-lg px-3 py-2 bg-white font-mono text-sm uppercase"
                          placeholder="e.g. NAPPS/GMB/001"
                        />
                        <button
                          type="button"
                          onClick={verifyNappsMembership}
                          disabled={nappsValidation.status === 'loading'}
                          className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold disabled:opacity-60 inline-flex items-center justify-center gap-2 whitespace-nowrap"
                        >
                          {nappsValidation.status === 'loading' ? (
                            <>
                              <Loader className="w-4 h-4 animate-spin" />
                              Verifying...
                            </>
                          ) : (
                            'Verify Annual Dues'
                          )}
                        </button>
                      </div>
                      {nappsValidation.status === 'valid' && (
                        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-green-100 border border-green-300 text-green-900 text-xs">
                          <CheckCircle className="w-4 h-4 text-green-700 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold">
                              Verified{nappsValidation.memberName ? `: ${nappsValidation.memberName}` : ''}
                            </div>
                            <div>{nappsValidation.message}</div>
                          </div>
                        </div>
                      )}
                      {nappsValidation.status === 'invalid' && (
                        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 border border-red-300 text-red-800 text-xs">
                          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold">Not Eligible — Loan Submission Blocked</div>
                            <div>{nappsValidation.message}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* National ID (NIN) or BVN */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-gray-50 border border-gray-200">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        National ID (NIN) {requireNinOrBvn ? '*' : '(Optional)'}
                      </label>
                      <input
                        type="text"
                        maxLength={11}
                        value={nin}
                        onChange={(e) => setNin(e.target.value.replace(/\D/g, ''))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white font-mono text-sm"
                        placeholder="11-digit NIN"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Bank Verification Number (BVN) {requireNinOrBvn ? '(or NIN above)' : '(Optional)'}
                      </label>
                      <input
                        type="text"
                        maxLength={11}
                        value={bvn}
                        onChange={(e) => setBvn(e.target.value.replace(/\D/g, ''))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white font-mono text-sm"
                        placeholder="11-digit BVN"
                      />
                    </div>
                    {requireNinOrBvn && (
                      <p className="md:col-span-2 text-xs text-gray-500">
                        At least one valid 11-digit National ID (NIN) or BVN is required for loan applications.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      {loanType === 'venture' ? 'Venture to Embark On *' : loanType === 'investment' ? 'Investment Purpose *' : loanType === 'educational' ? 'Educational Purpose *' : 'Purpose of Loan *'}
                    </label>
                    <textarea
                      required
                      rows={5}
                      value={formData.purpose}
                      onChange={(e) => handleInputChange('purpose', e.target.value)}
                      className={[
                        'w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent',
                        showValidation && (!formData.purpose || formData.purpose.trim().length < 20) ? 'border-red-300' : 'border-gray-300'
                      ].join(' ')}
                      placeholder={loanType === 'venture' ? "Describe the venture you intend to embark on (at least 20 characters)..." : loanType === 'investment' ? "Describe the investment or business activity (at least 20 characters)..." : loanType === 'educational' ? "Describe the educational purpose or course details (at least 20 characters)..." : "Describe the purpose of this loan (at least 20 characters)..."}
                      aria-invalid={showValidation && (!formData.purpose || formData.purpose.trim().length < 20)}
                    />
                    <p className="text-sm text-gray-500 mt-1">
                      {loanType === 'venture' ? 'Provide clear details of your venture.' : loanType === 'investment' ? 'Provide clear details of your investment.' : loanType === 'educational' ? 'Provide clear details of educational program and institution.' : 'Provide a clear purpose to support faster review.'}
                    </p>
                    {showValidation && (!formData.purpose || formData.purpose.trim().length < 20) && (
                      <p className="mt-1 text-sm text-red-600">Purpose is required (minimum 20 characters).</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={goBack}
                      className="inline-flex items-center justify-center px-5 py-2.5 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 font-medium w-full sm:w-auto"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      disabled={!canProceedStep2() || grantorValidation.status === 'loading'}
                      className="inline-flex items-center justify-center px-5 py-2.5 bg-primary-500 text-white rounded-lg hover:bg-primary-600 font-medium w-full sm:w-auto disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Next
                      <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-6" aria-label="Step 3: Documents">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Upload Payslip *</label>
                    <div className={[
                      'border-2 border-dashed rounded-lg p-6 text-center',
                      showValidation && !formData.payslip ? 'border-red-300 bg-red-50/30' : 'border-gray-300'
                    ].join(' ')}>
                      <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" aria-hidden="true" />
                      <p className="text-sm text-gray-700 mb-2">
                        {formData.payslip ? formData.payslip.name : 'Choose a JPG, PNG, or PDF (max 5MB)'}
                      </p>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={(e) => e.target.files && handleFileUpload(e.target.files[0])}
                        className="hidden"
                        id="payslip-upload"
                      />
                      <label
                        htmlFor="payslip-upload"
                        className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 cursor-pointer"
                      >
                        Choose file
                      </label>
                      <p className="text-xs text-gray-500 mt-2">Files are stored securely.</p>
                    </div>
                    {showValidation && !formData.payslip && (
                      <p className="mt-2 text-sm text-red-600">Payslip upload is required to continue.</p>
                    )}
                  </div>

                  {loanType === 'educational' && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Upload Admission Letter (optional)</label>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          onChange={(e) => handleEducationFile('admissionLetter', e.target.files?.[0] || null)}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Upload Student ID Card (optional)</label>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          onChange={(e) => handleEducationFile('studentIdCard', e.target.files?.[0] || null)}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Upload Other Documents (optional)</label>
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          multiple
                          onChange={(e) => handleOtherDocs(e.target.files)}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={goBack}
                      className="inline-flex items-center justify-center px-5 py-2.5 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 font-medium w-full sm:w-auto"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      disabled={!canProceedStep3()}
                      className="inline-flex items-center justify-center px-5 py-2.5 bg-primary-500 text-white rounded-lg hover:bg-primary-600 font-medium w-full sm:w-auto disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Next
                      <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-6" aria-label="Step 4: Review and submit">
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                    <div className="text-sm font-semibold text-gray-900">Review</div>
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div className="flex justify-between gap-2"><span className="text-gray-600">Loan type</span><span className="font-medium text-gray-900">{formatLoanType(loanType)}</span></div>
                      <div className="flex justify-between gap-2"><span className="text-gray-600">Tenure</span><span className="font-medium text-gray-900">{formData.tenure} months</span></div>
                      <div className="flex justify-between gap-2 sm:col-span-2"><span className="text-gray-600">Amount</span><span className="font-medium text-gray-900">₦{parseFloat(formData.amount || '0').toLocaleString()}</span></div>
                      <div className="sm:col-span-2">
                        <div className="text-gray-600 mb-1">Guarantors ({[formData.grantorPsn, ...additionalGuarantors.map((g) => g.psn)].filter((p) => p && p.trim()).length})</div>
                        <div className="space-y-1">
                          {formData.grantorPsn && (
                            <div className="flex justify-between gap-2 text-sm">
                              <span className="font-medium text-gray-900">1. {formData.grantorPsn}</span>
                              <span className="text-gray-600">{grantorValidation.memberName || 'Verified Member'}</span>
                            </div>
                          )}
                          {additionalGuarantors.map((g, idx) =>
                            g.psn.trim() ? (
                              <div key={idx} className="flex justify-between gap-2 text-sm">
                                <span className="font-medium text-gray-900">{idx + 2}. {g.psn.trim()}</span>
                                <span className="text-gray-600">{g.memberName || 'Verified Member'}</span>
                              </div>
                            ) : null
                          )}
                          {!formData.grantorPsn && additionalGuarantors.every((g) => !g.psn.trim()) && (
                            <span className="text-gray-500">-</span>
                          )}
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <div className="text-gray-600">Purpose</div>
                        <div className="mt-1 text-gray-900">{formData.purpose || '-'}</div>
                      </div>
                      <div className="flex justify-between gap-2 sm:col-span-2"><span className="text-gray-600">Payslip</span><span className="font-medium text-gray-900">{formData.payslip ? formData.payslip.name : 'Not uploaded'}</span></div>
                    </div>
                    {loanType !== 'cash' && (
                      <div className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-3">
                        Investment and educational loans have a maximum repayment period of 24 months. This rule is enforced both in the app and on the server.
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={goBack}
                      className="inline-flex items-center justify-center px-5 py-2.5 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 font-medium"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center px-6 py-3 bg-primary-500 text-white rounded-lg hover:bg-primary-600 font-medium"
                    >
                      <CreditCard className="w-5 h-5 mr-2" aria-hidden="true" />
                      Submit Loan Application
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>

        {/* Loan Summary & Info */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Automated Eligibility Check</h3>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Internal credit score</span>
              <span className="font-semibold text-gray-900">{eligibilityPreview.score}</span>
            </div>
            <div className="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden" aria-hidden="true">
              <div
                className="h-full bg-primary-500 transition-all"
                style={{ width: `${Math.round(((eligibilityPreview.score - 300) / 550) * 100)}%` }}
              />
            </div>
            <div className="mt-3 text-xs text-gray-600">
              This is an internal automated check based on your cooperative history and selected loan terms.
            </div>
            {eligibilityPreview.flags.length > 0 && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <div className="text-xs font-semibold text-amber-900">Flags</div>
                <ul className="mt-2 text-xs text-amber-800 space-y-1">
                  {eligibilityPreview.flags.slice(0, 5).map((f) => (
                    <li key={f}>• {f}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Loan Summary */}
          {formData.amount && (
            <div className="bg-white p-6 rounded-lg shadow">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Loan Summary</h3>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-gray-600">Loan Type:</span>
                  <span className="font-medium">{formatLoanType(loanType)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Amount:</span>
                  <span className="font-medium">₦{parseFloat(formData.amount || '0').toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Tenure:</span>
                  <span className="font-medium">{formData.tenure} months</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Monthly Payment:</span>
                  <span className="font-medium text-green-600">₦{calculateMonthlyPayment().toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}

          {/* Loan Requirements */}
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Requirements</h3>
            <div className="space-y-3">
              <div className="flex items-start">
                <CheckCircle className="w-5 h-5 text-green-500 mr-2 mt-0.5" />
                <span className="text-sm">Active cooperative membership</span>
              </div>
              <div className="flex items-start">
                <CheckCircle className="w-5 h-5 text-green-500 mr-2 mt-0.5" />
                <span className="text-sm">Valid grantor with active membership</span>
              </div>
              <div className="flex items-start">
                <CheckCircle className="w-5 h-5 text-green-500 mr-2 mt-0.5" />
                <span className="text-sm">Recent payslip (within 3 months)</span>
              </div>
              <div className="flex items-start">
                <CheckCircle className="w-5 h-5 text-green-500 mr-2 mt-0.5" />
                <span className="text-sm">No outstanding loan balance</span>
              </div>
            </div>
          </div>

          {/* Important Notes */}
          <div className="bg-yellow-50 p-6 rounded-lg">
            <h3 className="text-lg font-semibold text-yellow-900 mb-4 flex items-center">
              <AlertCircle className="w-5 h-5 mr-2" />
              Important Notes
            </h3>
            <ul className="text-sm text-yellow-800 space-y-2">
              <li>• Loans are Sharia-compliant with no interest charges</li>
              <li>• Processing time is 3-5 business days</li>
              <li>• Grantor must approve the guarantee request</li>
              <li>• Monthly deductions will be made from salary</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ApplyForLoan;
