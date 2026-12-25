/**
 * NAPPS Gombe Portal Integration Service
 * Validates member active annual dues & eligibility with https://www.nappsgombe.org
 * before allowing cooperative loan applications for the napps-mcs tenant.
 */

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
 * Validate a single NAPPS Gombe member for loan eligibility & annual dues payment
 */
async function validateMember({ membershipId, purpose = 'loan_application', loanAmount = null }) {
  const { baseUrl, apiKey } = getConfig();
  if (!apiKey) {
    return {
      configured: false,
      eligible: true,
      decision_message: 'NAPPS Gombe API key is not configured on this server.',
      validation_token: null,
      member: null
    };
  }

  const cleanId = (membershipId || '').toString().trim();
  if (!cleanId) {
    return {
      configured: true,
      eligible: false,
      decision_message: 'NAPPS Gombe Membership ID is required (e.g. NAPPS/GMB/001).',
      validation_token: null,
      member: null
    };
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

    if (!response.ok) {
      const reason =
        data.decision_message ||
        data.message ||
        data.error ||
        `NAPPS Gombe portal returned HTTP ${response.status}`;
      return {
        configured: true,
        eligible: false,
        status: response.status,
        decision_message: reason,
        validation_token: data.validation_token || null,
        member: data.member || null,
        raw: data
      };
    }

    const eligible = Boolean(data.eligible);
    return {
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
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    console.error('❌ [NappsGombeService] validateMember error:', err.message);
    return {
      configured: true,
      eligible: false,
      network_error: true,
      decision_message: isTimeout
        ? 'NAPPS Gombe verification timed out. Please try again in a moment.'
        : 'Unable to reach the NAPPS Gombe portal to verify your annual dues. Please try again shortly.',
      validation_token: null,
      member: null
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Batch validate multiple NAPPS Gombe members
 */
async function validateBatch({ membershipIds = [], purpose = 'loan_application' }) {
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
    if (!response.ok) {
      throw new Error(data.message || data.error || `NAPPS Gombe batch validation failed (HTTP ${response.status})`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  isConfigured,
  validateMember,
  validateBatch
};
