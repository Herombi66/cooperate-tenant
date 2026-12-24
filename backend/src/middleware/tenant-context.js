const { Op } = require('sequelize');
const tenantSettingsService = require('../modules/settings/services/tenant-settings.service');
const { Tenant, User } = require('../../models');
const tenantStorage = require('./tenant-storage');
const jwt = require('jsonwebtoken');

/**
 * Tenant Context Middleware
 * Resolves the tenant based on custom domain, subdomain, or header
 * Attaches tenant and tenantSettings to the request object
 */
const tenantContext = async (req, res, next) => {
  try {
    const rawHostHeader = (req.headers['x-forwarded-host'] || req.headers.host || req.hostname || '').toString();
    const rawHostname = rawHostHeader.split(',')[0].trim().split(':')[0] || req.hostname || '';
    const hostname = rawHostname.toLowerCase();
    const strippedHost = hostname.replace(/^www\./, '');
    const withWwwHost = `www.${strippedHost}`;
    let tenant = null;

    // 1. Try to find by Custom Domain (e.g., fmcksmcs.com, www.fmcksmcs.com)
    const possibleDomains = [
      hostname,
      strippedHost,
      withWwwHost,
      `http://${hostname}`,
      `https://${hostname}`,
      `http://${strippedHost}`,
      `https://${strippedHost}`,
      `http://${withWwwHost}`,
      `https://${withWwwHost}`
    ];

    tenant = await Tenant.findOne({
      where: {
        domain: { [Op.in]: possibleDomains },
        status: 'active'
      }
    });

    // 1b. Fast fallback for FMCK custom domain
    if (!tenant && (hostname.includes('fmcksmcs') || hostname.includes('fmck'))) {
      tenant = await Tenant.findOne({ where: { id: 'fmcksmcs', status: 'active' } });
    }

    // 1c. Fast fallback for NAPPS MCS custom domain (apex + www)
    if (!tenant && (hostname === 'cooperative.nappsgombe.org' || hostname === 'www.cooperative.nappsgombe.org' || hostname.includes('nappsgombe'))) {
      tenant = await Tenant.findOne({ where: { id: 'napps-mcs', status: 'active' } });
    }

    // 2. Try to find by Subdomain if not found (e.g., coop1.imanmcs.com -> coop1)
    if (!tenant) {
      // Assuming the main app runs on imanmcs.com or similar
      const parts = hostname.split('.');
      if (parts.length >= 3) {
        const subdomain = parts[0];
        tenant = await Tenant.findOne({ where: { subdomain, status: 'active' } });
      }
    }

    // 3. Check JWT Authorization token if user is logged in
    let tokenUser = null;
    if (req.headers['authorization']) {
      try {
        const parts = req.headers['authorization'].split(' ');
        const token = parts.length === 2 ? parts[1] : null;
        if (token && process.env.JWT_SECRET) {
          const decoded = jwt.verify(token, process.env.JWT_SECRET);
          tokenUser = decoded;
          // For authenticated maintenance super admin or non-super-admins, lock tenant to their assigned tenant_id
          if (decoded?.isMaintenanceSuperAdmin && decoded?.tenant_id) {
            tenant = await Tenant.findOne({ where: { id: decoded.tenant_id, status: 'active' } });
          } else if (decoded?.role !== 'super_admin' && decoded?.tenant_id) {
            tenant = await Tenant.findOne({ where: { id: decoded.tenant_id, status: 'active' } });
          } else if (decoded?.role !== 'super_admin' && decoded?.id) {
            const authUser = await User.findByPk(decoded.id);
            if (authUser?.tenant_id) {
              tenant = await Tenant.findOne({ where: { id: authUser.tenant_id, status: 'active' } });
            }
          }
        }
      } catch (jwtErr) {
        // Auth middleware will handle invalid tokens later
      }
    }

    // 4. Header or Query param fallback (only allowed if unauthenticated or for platform super-admin)
    if (!tenant && (!tokenUser || tokenUser.role === 'super_admin')) {
      const headerTenantId = req.headers['x-tenant-id'] || req.headers['X-Tenant-Id'] || req.query?.tenant;
      if (headerTenantId) {
        tenant = await Tenant.findOne({
          where: {
            [Op.or]: [{ id: headerTenantId }, { subdomain: headerTenantId }],
            status: 'active'
          }
        });
      }
    }

    // 4. Ultimate Fallback to Default Tenant
    if (!tenant) {
      tenant = await Tenant.findOne({ where: { id: 'default' } });
      
      if (!tenant) {
        // Create the default tenant if it doesn't exist (seed safeguard)
        tenant = await Tenant.create({
          id: 'default',
          name: 'Default Cooperative',
          cooperative_type: 'islamic',
          status: 'active'
        });
      }
    }

    req.tenant = tenant;
    req.tenantId = tenant.id;
    
    // Get tenant settings
    req.tenantSettings = await tenantSettingsService.get(req.tenantId);
    
    tenantStorage.run(tenant.id, () => {
      next();
    });
  } catch (error) {
    console.error('Error in tenant context middleware:', error);
    // Fallback to defaults on error
    req.tenantId = 'default';
    req.tenant = { id: 'default', cooperative_type: 'islamic' };
    req.tenantSettings = tenantSettingsService.getDefaultSettings();
    tenantStorage.run('default', () => {
      next();
    });
  }
};

module.exports = tenantContext;
