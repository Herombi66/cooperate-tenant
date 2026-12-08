/**
 * Loan Approval Controller
 * Handles approve, reject, reverse, bulk update, and liquidation logic.
 */
const { Loan, User, Contribution, LoanRepayment, LoanLiquidation, Notification, MembershipApplication, LoanAgreement, ActivityLog } = require('../../../../models');
const emailService = process.env.NODE_ENV === 'test'
  ? { sendLoanApprovedEmail: async () => {}, sendLoanRejectedEmail: async () => {}, sendLoanLiquidationNotice: async () => {}, sendLoanDisbursedEmail: async () => {} }
  : require('../../../../services/emailService');
const { Op, Transaction } = require('sequelize');
const { sequelize } = require('../../../../db/connection');
let PDFDocument;
try { PDFDocument = require('pdfkit'); } catch {}

const legacyLoanController = require('../../../../controllers/loanController');

const approveLoan = legacyLoanController.approveLoan;
const rejectLoan = legacyLoanController.rejectLoan;

const reverseDisbursement = async (req, res) => {
  try {
    const { id } = req.params;
    const loan = await Loan.findByPk(id);
    if (!loan) return res.status(404).json({ success: false, message: 'Loan not found' });
    if (!['disbursed', 'active'].includes(loan.status)) {
      return res.status(400).json({ success: false, message: `Cannot reverse disbursement for loan with status: ${loan.status}` });
    }
    const previousStatus = loan.status;
    await loan.update({ status: 'approved', disbursement_date: null, disbursed_by: null, monthly_repayment: null, total_repayment: null, first_repayment_date: null });
    if (req.user) {
      await ActivityLog.logActivity(req.user, 'reverse_disbursement', 'loan', loan.id, `Disbursement reversed for Loan #${loan.id}`, { previousStatus, newStatus: 'approved' }, req);
      await Notification.create({ user_id: loan.user_id, type: 'loan_update', title: 'Disbursement Reversed', message: `The disbursement for your loan #${loan.id} has been reversed.`, is_read: false });
    }
    res.json({ success: true, message: 'Disbursement reversed successfully', loan });
  } catch (error) {
    console.error('Reverse disbursement error:', error);
    res.status(500).json({ success: false, message: 'Server error reversing disbursement' });
  }
};

const reverseApproval = async (req, res) => {
  try {
    const { id } = req.params;
    const loan = await Loan.findByPk(id);
    if (!loan) return res.status(404).json({ success: false, message: 'Loan not found' });
    if (!['approved', 'waiting_disbursement'].includes(loan.status)) {
      return res.status(400).json({ success: false, message: `Cannot reverse approval for loan with status: ${loan.status}` });
    }
    const previousStatus = loan.status;
    await loan.update({ status: 'pending', approval_date: null, approved_by: null, amount_approved: null });
    if (req.user) {
      await ActivityLog.logActivity(req.user, 'reverse_approval', 'loan', loan.id, `Approval reversed for Loan #${loan.id}`, { previousStatus, newStatus: 'pending' }, req);
      await Notification.create({ user_id: loan.user_id, type: 'loan_update', title: 'Approval Reversed', message: `The approval for your loan #${loan.id} has been reversed.`, is_read: false });
    }
    res.json({ success: true, message: 'Approval reversed successfully', loan });
  } catch (error) {
    console.error('Reverse approval error:', error);
    res.status(500).json({ success: false, message: 'Server error reversing approval' });
  }
};

// Re-export liquidateLoan and getLoanLiquidationReceipt from legacy for now
// These are complex and tightly coupled — will be extracted in a future pass
const { liquidateLoan, getLoanLiquidationReceipt } = require('../../../../controllers/loanController');

module.exports = {
  approveLoan,
  rejectLoan,
  reverseDisbursement,
  reverseApproval,
  liquidateLoan,
  getLoanLiquidationReceipt
};
