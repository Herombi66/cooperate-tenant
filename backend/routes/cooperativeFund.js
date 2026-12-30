const express = require('express');
const { authenticateToken, authorizeRole } = require('../middleware/auth');
const cooperativeFundService = require('../services/cooperativeFundService');
const { ActivityLog } = require('../models');

const router = express.Router();

const VIEW_ROLES = [
  'admin', 'super_admin', 'chairman', 'president', 'vice_chairman',
  'treasurer', 'financial_secretary', 'secretary', 'assistant_secretary',
  'auditor', 'state_auditor'
];

const WRITE_ROLES = [
  'admin', 'super_admin', 'chairman', 'president', 'treasurer', 'financial_secretary'
];

router.use(authenticateToken);

// GET /api/cooperative-fund/summary - Unified summary metrics + paginated ledger
router.get('/summary', authorizeRole(VIEW_ROLES), async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenant_id || 'default';
    const { category, search, date_from, date_to, page = 1, limit = 25 } = req.query;

    const result = await cooperativeFundService.getSummaryAndLedger({
      tenantId,
      category,
      search,
      dateFrom: date_from,
      dateTo: date_to,
      page,
      limit
    });

    return res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching cooperative fund summary:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load Cooperative General Fund ledger'
    });
  }
});

// POST /api/cooperative-fund/entries - Record investment profit, operational profit, or other cooperative income
router.post('/entries', authorizeRole(WRITE_ROLES), async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenant_id || 'default';
    const {
      category = 'investment_profit',
      amount,
      description,
      reference,
      entry_date,
      member_name,
      member_psn
    } = req.body || {};

    const allowedManualCategories = ['investment_profit', 'operational_profit', 'other_income'];
    if (!allowedManualCategories.includes(category)) {
      return res.status(400).json({
        success: false,
        message: 'Manual entries must be investment_profit, operational_profit, or other_income. Registration and monthly administrative fees are routed automatically upon approval.'
      });
    }

    const numAmount = parseFloat(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid positive amount.'
      });
    }

    const adminName = req.user?.membershipApplication?.name || req.user?.name || req.user?.email || 'Administrator';
    const refVal = (reference && String(reference).trim()) || `FUND-${Date.now().toString(36).toUpperCase()}`;

    const { entry } = await cooperativeFundService.recordEntry({
      tenantId,
      category,
      amount: numAmount,
      memberName: member_name ? String(member_name).trim() : null,
      memberPsn: member_psn ? String(member_psn).trim() : null,
      reference: refVal,
      description: description ? String(description).trim() : cooperativeFundService.CATEGORY_LABELS[category],
      sourceType: 'manual_revenue_entry',
      approvedBy: req.user?.id || null,
      approvedByName: adminName,
      entryDate: entry_date ? new Date(entry_date) : new Date()
    });

    try {
      await ActivityLog.logActivity(
        req.user,
        'record_cooperative_fund_entry',
        'cooperative_revenue_entry',
        entry.id,
        `Credited ₦${numAmount.toLocaleString()} (${cooperativeFundService.CATEGORY_LABELS[category]}) to Cooperative General Fund`,
        { category, amount: numAmount, reference: refVal },
        req
      );
    } catch (_) {}

    return res.status(201).json({
      success: true,
      message: 'Revenue entry recorded in Cooperative General Fund & Revenue Account',
      data: entry
    });
  } catch (error) {
    console.error('Error recording cooperative fund entry:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to record revenue entry'
    });
  }
});

// GET /api/cooperative-fund/export - Export ledger entries as CSV
router.get('/export', authorizeRole(VIEW_ROLES), async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenant_id || 'default';
    const { category, search, date_from, date_to } = req.query;

    const result = await cooperativeFundService.getSummaryAndLedger({
      tenantId,
      category,
      search,
      dateFrom: date_from,
      dateTo: date_to,
      page: 1,
      limit: 5000
    });

    const escapeCsv = (val) => {
      const s = val == null ? '' : String(val);
      if (s.includes('"') || s.includes(',') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const headers = ['Date', 'Category', 'Member Name', 'Member ID', 'Amount (NGN)', 'Reference', 'Description', 'Approved By', 'Receipt URL'];
    const lines = [headers.join(',')];

    for (const row of result.entries) {
      lines.push([
        row.entry_date ? new Date(row.entry_date).toISOString().slice(0, 10) : '',
        row.category_label || row.category,
        row.member_name || '',
        row.member_psn || '',
        row.amount,
        row.reference || '',
        row.description || '',
        row.approved_by_name || '',
        row.receipt_url || ''
      ].map(escapeCsv).join(','));
    }

    const filename = `cooperative_general_fund_${tenantId}_${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(lines.join('\n'));
  } catch (error) {
    console.error('Error exporting cooperative fund CSV:', error);
    return res.status(500).json({ success: false, message: 'Failed to export ledger' });
  }
});

module.exports = router;
