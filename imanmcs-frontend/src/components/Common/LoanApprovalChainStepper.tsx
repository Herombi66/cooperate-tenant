import React from 'react';
import { CheckCircle2, Clock, XCircle, Circle } from 'lucide-react';

export interface ApprovalChainStage {
  stage: number;
  label: string;
  roles?: string[];
  user_ids?: number[];
  status: 'pending' | 'approved' | 'rejected';
  actor_id?: number | null;
  actor_name?: string | null;
  actor_role?: string | null;
  acted_at?: string | null;
  comment?: string | null;
}

export interface ApprovalChainData {
  enabled?: boolean;
  current_stage?: number;
  stages?: ApprovalChainStage[];
}

interface LoanApprovalChainStepperProps {
  guarantorStatus?: string;
  loanStatus: string;
  approvalChain?: ApprovalChainData | null;
  compact?: boolean;
}

export const LoanApprovalChainStepper: React.FC<LoanApprovalChainStepperProps> = ({
  guarantorStatus = 'pending',
  loanStatus,
  approvalChain,
  compact = false
}) => {
  if (!approvalChain || !Array.isArray(approvalChain.stages) || approvalChain.stages.length === 0) {
    return null;
  }

  const normLoanStatus = String(loanStatus || 'pending').toLowerCase();
  const isLoanDisbursed = ['disbursed', 'active', 'completed'].includes(normLoanStatus);
  const isWaitingDisbursement = normLoanStatus === 'waiting_disbursement';
  const isLoanRejected = normLoanStatus === 'rejected';

  const gApproved = guarantorStatus === 'approved';
  const gRejected = guarantorStatus === 'rejected';

  return (
    <div className={`rounded-lg border border-gray-200 bg-gray-50/80 ${compact ? 'p-3 mt-3' : 'p-4 mt-4'}`}>
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-700">
          Loan Approval Chain
        </span>
        {!isLoanRejected && !isWaitingDisbursement && !isLoanDisbursed && approvalChain.current_stage && (
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
            Active: Executive Stage {approvalChain.current_stage} of {approvalChain.stages.length}
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        {/* Step 0: Guarantors */}
        <div className="flex items-start gap-2.5 text-xs">
          {gApproved ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
          ) : gRejected ? (
            <XCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
          ) : (
            <Clock className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-medium text-gray-900">Guarantors Verification</span>
              <span
                className={`font-semibold ${
                  gApproved ? 'text-emerald-700' : gRejected ? 'text-red-700' : 'text-amber-700'
                }`}
              >
                {gApproved ? 'Approved' : gRejected ? 'Rejected' : 'Pending'}
              </span>
            </div>
          </div>
        </div>

        {/* Executive Stages */}
        {approvalChain.stages.map((st) => {
          const isApproved = st.status === 'approved';
          const isRejected = st.status === 'rejected';
          const isActive = !isLoanRejected && st.status === 'pending' && Number(approvalChain.current_stage) === Number(st.stage);

          return (
            <div key={st.stage} className="flex items-start gap-2.5 text-xs">
              {isApproved ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
              ) : isRejected ? (
                <XCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
              ) : isActive ? (
                <Clock className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
              ) : (
                <Circle className="w-4 h-4 text-gray-300 mt-0.5 flex-shrink-0" />
              )}

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className={`font-medium ${isActive ? 'text-gray-900' : 'text-gray-800'}`}>
                    Stage {st.stage}: {st.label}
                  </span>
                  <span
                    className={`font-semibold ${
                      isApproved
                        ? 'text-emerald-700'
                        : isRejected
                          ? 'text-red-700'
                          : isActive
                            ? 'text-amber-700'
                            : 'text-gray-400'
                    }`}
                  >
                    {isApproved
                      ? 'Approved'
                      : isRejected
                        ? 'Disapproved'
                        : isActive
                          ? 'Pending Review'
                          : 'Awaiting Previous Stage'}
                  </span>
                </div>

                {st.actor_name && (
                  <p className="text-[11px] text-gray-600 mt-0.5">
                    {isApproved ? 'Approved' : 'Disapproved'} by <strong>{st.actor_name}</strong>
                    {st.acted_at ? ` on ${new Date(st.acted_at).toLocaleDateString()}` : ''}
                  </p>
                )}
                {st.comment && (
                  <p className={`text-[11px] mt-0.5 ${isRejected ? 'text-red-700' : 'text-gray-600'}`}>
                    Note: {st.comment}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {/* Final Step: Disbursement */}
        <div className="flex items-start gap-2.5 text-xs">
          {isLoanDisbursed ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
          ) : isWaitingDisbursement ? (
            <Clock className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
          ) : (
            <Circle className="w-4 h-4 text-gray-300 mt-0.5 flex-shrink-0" />
          )}
          <div className="flex-1 min-w-0 flex items-center justify-between gap-1">
            <span className="font-medium text-gray-800">Disbursement</span>
            <span
              className={`font-semibold ${
                isLoanDisbursed
                  ? 'text-emerald-700'
                  : isWaitingDisbursement
                    ? 'text-blue-700'
                    : 'text-gray-400'
              }`}
            >
              {isLoanDisbursed
                ? 'Disbursed'
                : isWaitingDisbursement
                  ? 'Ready for Disbursement'
                  : 'Pending Approvals'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
