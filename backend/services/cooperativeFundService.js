const { Op } = require('sequelize');
const CooperativeRevenueEntry = require('../models/CooperativeRevenueEntry');
const User = require('../models/User');
const MembershipApplication = require('../models/MembershipApplication');

const CATEGORY_LABELS = {
  registration_fee: 'Registration Fee',
  monthly_admin_fee: 'Monthly Administrative Charge',
  investment_profit: 'Investment Profit',
  operational_profit: 'Operational Profit',
  other_income: 'Other Cooperative Income'
};

let tableEnsured = false;
async function ensureTableReady() {
  if (tableEnsured) return;
  try {
    await CooperativeRevenueEntry.sync();
    tableEnsured = true;
  } catch (err) {
    console.warn('⚠️ [CooperativeFundService] Table sync notice:', err.message);
  }
}

/**
 * Idempotently record a credit entry into the Cooperative General Fund & Revenue Account.
 * Duplicate entries with the same sourceKey are skipped safely.
 */
async function recordEntry({
  tenantId,
  category,
  amount,
  memberId = null,
  memberApplicationId = null,
  memberName = null,
  memberPsn = null,
  reference = null,
  receiptUrl = null,
  description = null,
  sourceKey = null,
  sourceType = null,
  sourceId = null,
  approvedBy = null,
  approvedByName = null,
  entryDate = new Date(),
  metadata = null
}) {
  await ensureTableReady();

  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return { created: false, entry: null, reason: 'non_positive_amount' };
  }

  const cleanTenant = (tenantId || 'default').toString().toLowerCase().trim();

  if (sourceKey) {
    const existing = await CooperativeRevenueEntry.findOne({
      where: { source_key: sourceKey }
    });
    if (existing) {
      return { created: false, duplicate: true, entry: existing };
    }
  }

  const entry = await CooperativeRevenueEntry.create({
    tenant_id: cleanTenant,
    category,
    amount: Math.round(numAmount * 100) / 100,
    member_id: memberId || null,
    member_application_id: memberApplicationId || null,
    member_name: memberName || null,
    member_psn: memberPsn || null,
    reference: reference || null,
    receipt_url: receiptUrl || null,
    description: description || CATEGORY_LABELS[category] || category,
    source_key: sourceKey || null,
    source_type: sourceType || null,
    source_id: sourceId || null,
    approved_by: approvedBy || null,
    approved_by_name: approvedByName || 'Administrator',
    entry_date: entryDate || new Date(),
    metadata: metadata || null
  });

  return { created: true, duplicate: false, entry };
}

/**
 * Route an approved member's ₦5,000 Registration Fee into the Cooperative General Fund.
 * MUST ONLY be invoked after explicit admin approval.
 */
async function recordRegistrationFee({ application, memberUser = null, amount = 5000, adminUser = null }) {
  if (!application || !application.id) return { created: false, entry: null };

  const meta = (application.metadata && typeof application.metadata === 'object') ? application.metadata : {};
  const feeAmount = Number(amount || meta.registration_fee_amount || 5000) || 5000;
  const adminName = adminUser?.membershipApplication?.name || adminUser?.name || adminUser?.email || 'Administrator';
  const tenantId = application.tenant_id || 'napps-mcs';

  return recordEntry({
    tenantId,
    category: 'registration_fee',
    amount: feeAmount,
    memberId: memberUser?.id || null,
    memberApplicationId: application.id,
    memberName: application.name || null,
    memberPsn: application.psn || null,
    reference: `REG-${application.psn || application.id}`,
    receiptUrl: meta.registration_fee_receipt_url || null,
    description: `Registration Fee for ${application.name} (${application.psn || `App #${application.id}`})`,
    sourceKey: `reg_fee:app:${application.id}`,
    sourceType: 'membership_application',
    sourceId: application.id,
    approvedBy: adminUser?.id || null,
    approvedByName: adminName,
    entryDate: new Date(),
    metadata: {
      receipt_name: meta.registration_fee_receipt_name || null,
      receipt_mime: meta.registration_fee_receipt_mime || null,
      membership_category: meta.membership_category || 'napps_member'
    }
  });
}

/**
 * Route a collected ₦1,000 Monthly Administrative Charge into the Cooperative General Fund.
 */
async function recordMonthlyAdminFee({ contribution, memberUser = null, amount = null, adminUser = null }) {
  if (!contribution || !contribution.id) return { created: false, entry: null };

  const meta = (contribution.metadata && typeof contribution.metadata === 'object') ? contribution.metadata : {};
  const feeAmount = Number(amount ?? meta.fee_deducted ?? 0);
  if (!Number.isFinite(feeAmount) || feeAmount <= 0) {
    return { created: false, entry: null, reason: 'no_fee_deducted' };
  }

  let resolvedUser = memberUser;
  if (!resolvedUser && contribution.user_id) {
    try {
      resolvedUser = await User.findByPk(contribution.user_id, {
        include: [{ model: MembershipApplication, as: 'membershipApplication' }]
      });
    } catch (_) {}
  }

  const app = resolvedUser?.membershipApplication || null;
  const memberName = app?.name || resolvedUser?.name || `Member #${contribution.user_id}`;
  const memberPsn = app?.psn || null;
  const adminName = adminUser?.membershipApplication?.name || adminUser?.name || adminUser?.email || 'Administrator';
  const periodLabel = contribution.month && contribution.year ? `${contribution.month}/${contribution.year}` : '';

  return recordEntry({
    tenantId: contribution.tenant_id || resolvedUser?.tenant_id || 'napps-mcs',
    category: 'monthly_admin_fee',
    amount: feeAmount,
    memberId: contribution.user_id || null,
    memberApplicationId: app?.id || null,
    memberName,
    memberPsn,
    reference: `ADM-${contribution.id}${periodLabel ? `-${contribution.month}_${contribution.year}` : ''}`,
    receiptUrl: meta.receipt_url || null,
    description: `Monthly Administrative Charge${periodLabel ? ` (${periodLabel})` : ''} - ${memberName}`,
    sourceKey: `admin_fee:contrib:${contribution.id}`,
    sourceType: 'contribution',
    sourceId: contribution.id,
    approvedBy: adminUser?.id || contribution.approved_by || null,
    approvedByName: adminName,
    entryDate: contribution.approval_date || contribution.contribution_date || new Date(),
    metadata: {
      month: contribution.month,
      year: contribution.year,
      gross_amount: meta.gross_amount || null,
      net_amount: meta.net_amount || contribution.total_amount
    }
  });
}

/**
 * Retrieve unified summary metrics & paginated ledger entries for a tenant.
 */
async function getSummaryAndLedger({
  tenantId,
  category = null,
  search = null,
  dateFrom = null,
  dateTo = null,
  page = 1,
  limit = 25
}) {
  await ensureTableReady();

  const cleanTenant = (tenantId || 'default').toString().toLowerCase().trim();
  const baseTenantWhere = { tenant_id: cleanTenant };

  // Compute global summary totals for this tenant
  const allEntries = await CooperativeRevenueEntry.findAll({
    where: baseTenantWhere,
    attributes: ['category', 'amount']
  });

  const summary = {
    account_title: 'Cooperative General Fund & Revenue Account',
    total_registration_fees: 0,
    registration_fee_count: 0,
    total_monthly_admin_fees: 0,
    monthly_admin_fee_count: 0,
    total_investment_profits: 0,
    investment_profit_count: 0,
    total_operational_profits: 0,
    operational_profit_count: 0,
    total_investment_and_operational_profits: 0,
    profit_count: 0,
    total_other_income: 0,
    other_income_count: 0,
    grand_total_balance: 0,
    total_entries: allEntries.length
  };

  for (const row of allEntries) {
    const amt = parseFloat(row.amount) || 0;
    summary.grand_total_balance += amt;
    if (row.category === 'registration_fee') {
      summary.total_registration_fees += amt;
      summary.registration_fee_count += 1;
    } else if (row.category === 'monthly_admin_fee') {
      summary.total_monthly_admin_fees += amt;
      summary.monthly_admin_fee_count += 1;
    } else if (row.category === 'investment_profit') {
      summary.total_investment_profits += amt;
      summary.investment_profit_count += 1;
      summary.total_investment_and_operational_profits += amt;
      summary.profit_count += 1;
    } else if (row.category === 'operational_profit') {
      summary.total_operational_profits += amt;
      summary.operational_profit_count += 1;
      summary.total_investment_and_operational_profits += amt;
      summary.profit_count += 1;
    } else {
      summary.total_other_income += amt;
      summary.other_income_count += 1;
    }
  }

  // Round currency totals cleanly
  for (const key of [
    'total_registration_fees',
    'total_monthly_admin_fees',
    'total_investment_profits',
    'total_operational_profits',
    'total_investment_and_operational_profits',
    'total_other_income',
    'grand_total_balance'
  ]) {
    summary[key] = Math.round(summary[key] * 100) / 100;
  }

  // Build filtered ledger query
  const where = { ...baseTenantWhere };
  if (category && category !== 'all') {
    if (category === 'profits') {
      where.category = { [Op.in]: ['investment_profit', 'operational_profit'] };
    } else {
      where.category = category;
    }
  }
  if (dateFrom || dateTo) {
    where.entry_date = {};
    if (dateFrom) where.entry_date[Op.gte] = new Date(dateFrom);
    if (dateTo) {
      const end = new Date(dateTo);
      end.setHours(23, 59, 59, 999);
      where.entry_date[Op.lte] = end;
    }
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    const likeOp = CooperativeRevenueEntry.sequelize.getDialect() === 'postgres' ? Op.iLike : Op.like;
    where[Op.or] = [
      { member_name: { [likeOp]: q } },
      { member_psn: { [likeOp]: q } },
      { reference: { [likeOp]: q } },
      { description: { [likeOp]: q } },
      { approved_by_name: { [likeOp]: q } }
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 25));
  const offset = (pageNum - 1) * limitNum;

  const { count, rows } = await CooperativeRevenueEntry.findAndCountAll({
    where,
    order: [['entry_date', 'DESC'], ['id', 'DESC']],
    limit: limitNum,
    offset
  });

  const entries = rows.map((r) => {
    const json = r.toJSON();
    return {
      ...json,
      amount: parseFloat(json.amount) || 0,
      category_label: CATEGORY_LABELS[json.category] || json.category
    };
  });

  return {
    summary,
    entries,
    pagination: {
      total: count,
      page: pageNum,
      limit: limitNum,
      pages: Math.ceil(count / limitNum)
    }
  };
}

module.exports = {
  CATEGORY_LABELS,
  ensureTableReady,
  recordEntry,
  recordRegistrationFee,
  recordMonthlyAdminFee,
  getSummaryAndLedger
};
