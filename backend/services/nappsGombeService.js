/**
 * NAPPS Gombe Portal Integration Service
 * Validates member active annual dues & eligibility with https://www.nappsgombe.org
 * before allowing cooperative loan applications for the napps-mcs tenant,
 * and persists every API fetch (successful & unsuccessful) for admin audit tracking.
 */

const { Op } = require('sequelize');

const DEFAULT_BASE_URL = 'https://www.nappsgombe.org/api/v1/integrations/cooperative';
const REQUEST_TIMEOUT_MS = 15000;

function getConfig() {
  const baseUrl = (process.env.NAPPS_PORTAL_API_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  const apiKey = (process.env.NAPPS_PORTAL_API_KEY || '').trim();
  return { baseUrl, apiKey };
}

function isConfigured() {
  return Boolean(getConfig().apiKey);
}

/**
 * Persist every NAPPS Gombe API validation fetch into ActivityLog for the Admin Dashboard tracker.
 */
async function logValidationAttempt({
  req = null,
  tenantId = 'napps-mcs',
  trigger = 'loan_validation',
  endpoint = '/validate-member',
  membershipId = '',
  loanAmount = null,
  purpose = 'loan_application',
  result = {},
  durationMs = null,
  applicant = null
}) {
  try {
    const { ActivityLog } = require('../models');
    if (!ActivityLog) return null;

    const cleanTenant = (tenantId || req?.tenantId || req?.user?.tenant_id || 'napps-mcs').toString().toLowerCase().trim();
    const isSuccess = Boolean(result.eligible);
    const outcome = isSuccess ? 'successful' : 'unsuccessful';
    const memberFullName = result?.member?.full_name || null;
    const applicantName = applicant?.name || req?.user?.membershipApplication?.name || req?.user?.name || 'Member';
    const applicantPsn = applicant?.psn || req?.user?.membershipApplication?.psn || null;
    const reason = result.decision_message || (isSuccess ? 'Eligible' : 'Validation failed');

    const description = isSuccess
      ? `NAPPS Gombe validation PASSED for ${membershipId}${memberFullName ? ` (${memberFullName})` : ''}: ${reason}`
      : `NAPPS Gombe validation FAILED for ${membershipId}: ${reason}`;

    return await ActivityLog.create({
      tenant_id: cleanTenant,
      user_id: applicant?.id || req?.user?.id || null,
      user_role: req?.user?.role || 'member',
      user_name: applicantName,
      action: isSuccess ? 'napps_portal_validation_success' : 'napps_portal_validation_failed',
      resource_type: 'napps_portal_api',
      resource_id: null,
      description,
      metadata: {
        endpoint,
        trigger,
        membership_id: membershipId,
        loan_amount: loanAmount !== null && loanAmount !== undefined ? Number(loanAmount) : null,
        purpose,
        http_status: result.status || null,
        network_error: Boolean(result.network_error),
        configured: result.configured !== false,
        eligible: isSuccess,
        outcome,
        decision_message: reason,
        validation_token: result.validation_token || null,
        member_name: memberFullName,
        applicant_name: applicantName,
        applicant_psn: applicantPsn,
        duration_ms: durationMs
      },
      ip_address: req?.ip || req?.connection?.remoteAddress || null,
      user_agent: req?.headers?.['user-agent'] || null
    });
  } catch (logErr) {
    console.warn('⚠️ [NappsGombeService] Failed to persist validation log:', logErr.message);
    return null;
  }
}

/**
 * Validate a single NAPPS Gombe member for loan eligibility & annual dues payment
 */
async function validateMember({
  membershipId,
  purpose = 'loan_application',
  loanAmount = null,
  req = null,
  tenantId = 'napps-mcs',
  trigger = 'loan_validation',
  applicant = null
}) {
  const startTime = Date.now();
  const { baseUrl, apiKey } = getConfig();
  const cleanId = (membershipId || '').toString().trim();

  if (!apiKey) {
    const resObj = {
      configured: false,
      eligible: true,
      decision_message: 'NAPPS Gombe API key is not configured on this server.',
      validation_token: null,
      member: null
    };
    return resObj;
  }

  if (!cleanId) {
    const resObj = {
      configured: true,
      eligible: false,
      status: 400,
      decision_message: 'NAPPS Gombe Membership ID is required (e.g. NAPPS/GMB/001).',
      validation_token: null,
      member: null
    };
    await logValidationAttempt({ req, tenantId, trigger, membershipId: cleanId, loanAmount, purpose, result: resObj, durationMs: Date.now() - startTime, applicant });
    return resObj;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const payload = {
      membership_id: cleanId,
      purpose: purpose || 'loan_application'
    };
    if (loanAmount !== null && loanAmount !== undefined && Number.isFinite(Number(loanAmount))) {
      payload.loan_amount = Number(loanAmount);
    }

    const response = await fetch(`${baseUrl}/validate-member`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-API-Key': apiKey
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    const durationMs = Date.now() - startTime;

    if (!response.ok) {
      const reason =
        data.decision_message ||
        data.message ||
        data.error ||
        `NAPPS Gombe portal returned HTTP ${response.status}`;
      const resObj = {
        configured: true,
        eligible: false,
        status: response.status,
        decision_message: reason,
        validation_token: data.validation_token || null,
        member: data.member || null,
        raw: data
      };
      await logValidationAttempt({ req, tenantId, trigger, membershipId: cleanId, loanAmount, purpose, result: resObj, durationMs, applicant });
      return resObj;
    }

    const eligible = Boolean(data.eligible);
    const resObj = {
      configured: true,
      eligible,
      status: response.status,
      decision_message:
        data.decision_message ||
        (eligible
          ? 'Member annual dues verified and eligible.'
          : 'Member is not eligible according to NAPPS Gombe portal.'),
      validation_token: data.validation_token || null,
      member: data.member || null,
      raw: data
    };
    await logValidationAttempt({ req, tenantId, trigger, membershipId: cleanId, loanAmount, purpose, result: resObj, durationMs, applicant });
    return resObj;
  } catch (err) {
    const durationMs = Date.now() - startTime;
    const isTimeout = err?.name === 'AbortError';
    console.error('❌ [NappsGombeService] validateMember error:', err.message);
    const resObj = {
      configured: true,
      eligible: false,
      network_error: true,
      decision_message: isTimeout
        ? 'NAPPS Gombe verification timed out. Please try again in a moment.'
        : 'Unable to reach the NAPPS Gombe portal to verify your annual dues. Please try again shortly.',
      validation_token: null,
      member: null
    };
    await logValidationAttempt({ req, tenantId, trigger, membershipId: cleanId, loanAmount, purpose, result: resObj, durationMs, applicant });
    return resObj;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Batch validate multiple NAPPS Gombe members
 */
async function validateBatch({ membershipIds = [], purpose = 'loan_application', req = null, tenantId = 'napps-mcs' }) {
  const startTime = Date.now();
  const { baseUrl, apiKey } = getConfig();
  if (!apiKey) {
    throw new Error('NAPPS Gombe API key is not configured on this server.');
  }

  const cleanIds = Array.isArray(membershipIds)
    ? membershipIds.map((id) => String(id || '').trim()).filter(Boolean)
    : [];

  if (cleanIds.length === 0) {
    return { results: [] };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}/validate-batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-API-Key': apiKey
      },
      body: JSON.stringify({
        membership_ids: cleanIds,
        purpose: purpose || 'loan_application'
      }),
      signal: controller.signal
    });

    const data = await response.json().catch(() => ({}));
    const durationMs = Date.now() - startTime;
    await logValidationAttempt({
      req,
      tenantId,
      trigger: 'batch_check',
      endpoint: '/validate-batch',
      membershipId: cleanIds.join(', ').slice(0, 120),
      purpose,
      result: {
        configured: true,
        eligible: response.ok,
        status: response.status,
        decision_message: response.ok
          ? `Batch validated ${cleanIds.length} member(s)`
          : (data.message || data.error || `Batch validation failed (HTTP ${response.status})`)
      },
      durationMs
    });

    if (!response.ok) {
      throw new Error(data.message || data.error || `NAPPS Gombe batch validation failed (HTTP ${response.status})`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Query persisted NAPPS Gombe API validation logs for the Admin Dashboard tracker.
 */
async function getValidationLogs({ tenantId = 'napps-mcs', status = 'all', search = '', page = 1, limit = 20 }) {
  const { ActivityLog } = require('../models');
  const cleanTenant = (tenantId || 'napps-mcs').toString().toLowerCase().trim();

  const baseWhere = {
    tenant_id: cleanTenant,
    resource_type: 'napps_portal_api'
  };

  // Fetch recent logs to compute accurate summary counts
  const allRows = await ActivityLog.findAll({
    where: baseWhere,
    order: [['created_at', 'DESC'], ['id', 'DESC']],
    limit: 1000
  });

  let successful = 0;
  let unsuccessful = 0;
  let networkErrors = 0;

  const formattedAll = allRows.map((row) => {
    const meta = (row.metadata && typeof row.metadata === 'object') ? row.metadata : {};
    const isOk = row.action === 'napps_portal_validation_success' || meta.eligible === true;
    if (isOk) successful += 1;
    else unsuccessful += 1;
    if (meta.network_error) networkErrors += 1;

    return {
      id: row.id,
      created_at: row.created_at,
      outcome: isOk ? 'successful' : 'unsuccessful',
      eligible: isOk,
      trigger: meta.trigger || 'loan_validation',
      endpoint: meta.endpoint || '/validate-member',
      membership_id: meta.membership_id || '—',
      member_name: meta.member_name || null,
      applicant_name: meta.applicant_name || row.user_name || 'Member',
      applicant_psn: meta.applicant_psn || null,
      loan_amount: meta.loan_amount ?? null,
      http_status: meta.http_status || null,
      network_error: Boolean(meta.network_error),
      duration_ms: meta.duration_ms ?? null,
      decision_message: meta.decision_message || row.description || '—',
      validation_token: meta.validation_token || null
    };
  });

  const total = formattedAll.length;
  const successRate = total > 0 ? Math.round((successful / total) * 100) : 0;

  // Apply filters
  let filtered = formattedAll;
  if (status === 'successful') {
    filtered = filtered.filter((r) => r.outcome === 'successful');
  } else if (status === 'unsuccessful') {
    filtered = filtered.filter((r) => r.outcome === 'unsuccessful');
  }

  const q = String(search || '').trim().toLowerCase();
  if (q) {
    filtered = filtered.filter((r) =>
      String(r.membership_id || '').toLowerCase().includes(q) ||
      String(r.member_name || '').toLowerCase().includes(q) ||
      String(r.applicant_name || '').toLowerCase().includes(q) ||
      String(r.applicant_psn || '').toLowerCase().includes(q) ||
      String(r.decision_message || '').toLowerCase().includes(q) ||
      String(r.validation_token || '').toLowerCase().includes(q)
    );
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const start = (pageNum - 1) * limitNum;
  const paginated = filtered.slice(start, start + limitNum);

  return {
    configured: isConfigured(),
    summary: {
      total,
      successful,
      unsuccessful,
      network_errors: networkErrors,
      success_rate: successRate
    },
    logs: paginated,
    pagination: {
      total: filtered.length,
      page: pageNum,
      limit: limitNum,
      pages: Math.max(1, Math.ceil(filtered.length / limitNum))
    }
  };
}

module.exports = {
  isConfigured,
  validateMember,
  validateBatch,
  getValidationLogs
};
