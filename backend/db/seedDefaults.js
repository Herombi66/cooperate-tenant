const bcrypt = require('bcryptjs');
const { Tenant, PlatformAdmin, MembershipApplication, User, Settings, CustomField } = require('../models');
const tenantSettingsService = require('../src/modules/settings/services/tenant-settings.service');

async function seedDefaults() {
  try {
    console.log('🌱 Checking / seeding default tenants and admin accounts...');

    // 1. Default Tenant
    let defaultTenant = await Tenant.findOne({ where: { id: 'default' } });
    if (!defaultTenant) {
      defaultTenant = await Tenant.create({
        id: 'default',
        name: 'IMAN Cooperative Society',
        cooperative_type: 'islamic',
        subdomain: 'default',
        status: 'active',
        features: {
          landing_page: true,
          loans: true,
          layyah: true,
          expenses: true,
          profit_sharing: true,
          withdrawals: true
        }
      });
      console.log('✅ Created default tenant');
    }

    // 2. FMCK Tenant
    let fmckTenant = await Tenant.findOne({ where: { id: 'fmcksmcs' } });
    if (!fmckTenant) {
      fmckTenant = await Tenant.create({
        id: 'fmcksmcs',
        name: 'Federal Medical Centre Kumo Staff MPCS Ltd',
        domain: 'www.fmcksmcs.com',
        subdomain: 'fmcksmcs',
        cooperative_type: 'conventional',
        theme: {
          primaryColor: '#03490b',
          secondaryColor: '#5cd674'
        },
        features: {
          landing_page: true,
          loans: true,
          layyah: false,
          expenses: true,
          profit_sharing: true,
          withdrawals: false
        },
        status: 'active'
      });
      console.log('✅ Created FMCKSMCS tenant');
    } else if (!fmckTenant.domain) {
      await fmckTenant.update({ domain: 'www.fmcksmcs.com' });
      console.log('✅ Set FMCKSMCS tenant domain to www.fmcksmcs.com');
    }

    // 2b. NAPPS Multipurpose Cooperative Society Limited (Gombe State) Tenant
    const nappsTenantId = 'napps-mcs';
    const nappsTenantName = 'NAPPS Multipurpose Cooperative Society Limited (Gombe State)';
    let nappsTenant = await Tenant.findOne({ where: { id: nappsTenantId } });
    if (!nappsTenant) {
      const nappsSubdomainTaken = await Tenant.findOne({ where: { subdomain: 'napps' } });
      nappsTenant = await Tenant.create({
        id: nappsTenantId,
        name: nappsTenantName,
        domain: 'www.cooperative.nappsgombe.org',
        subdomain: nappsSubdomainTaken ? nappsTenantId : 'napps',
        cooperative_type: 'conventional',
        status: 'active',
        theme: {
          primaryColor: '#0B5E28',
          secondaryColor: '#EAB308',
          logoUrl: '/napps-logo.jpg',
          customLogoUrl: '/napps-logo.jpg',
          faviconUrl: '/napps-logo.jpg'
        },
        features: {
          landing_page: true,
          loans: true,
          layyah: false,
          expenses: true,
          profit_sharing: true,
          withdrawals: true
        }
      });
      console.log('✅ Created NAPPS MCS tenant (napps-mcs)');
    } else if (!nappsTenant.domain || nappsTenant.domain === 'cooperative.nappsgombe.org') {
      await nappsTenant.update({ domain: 'www.cooperative.nappsgombe.org' });
      console.log('✅ Set NAPPS MCS tenant domain to www.cooperative.nappsgombe.org');
    }

    // Seed initial NAPPS bye-law settings ONLY if not yet configured (preserves admin changes in production)
    try {
      const existingNappsConfig = await Settings.findOne({
        where: { key: `tenant:${nappsTenantId}:config` },
        skipTenant: true
      });
      if (!existingNappsConfig) {
        await tenantSettingsService.update(nappsTenantId, {
          cooperative_name: nappsTenantName,
          cooperative_logo: '/napps-logo.jpg',
          address: 'Gombe State Chapter, Nigeria',
          contact_email: 'nappsmcsgombe2026@gmail.com',
          contact_website: 'https://www.cooperative.nappsgombe.org',
          contribution_mode: 'member_self_upload',
          require_registration_fee_proof: true,
          registration_fee: 5000,
          auto_deduct_registration_fee: false,
          monthly_admin_fee: 1000,
          auto_deduct_monthly_admin_fee: true,
          auto_generate_psn: true,
          allow_non_napps_registration: true,
          require_profile_completion: true,
          require_bylaw_popup: true,
          require_nin_or_bvn_for_loan: true,
          require_guarantors: true,
          min_guarantors_count: 2,
          require_guarantor_savings_coverage: true,
          guarantor_savings_coverage_percent: 100,
          enforce_guarantor_half_savings_cap: true,
          guarantor_borrower_savings_cap_percent: 50,
          chronological_savings_only: true,
          non_interest_school_scheme: true,
          profit_sharing_frequency: 'annual',
          enforce_bylaw_dividend_eligibility: true,
          dividend_cutoff_month: 6,
          non_interest_profit_sharing: true,
          enable_multi_stage_loan_approval: true,
          require_distinct_loan_approvers: true,
          loan_approval_stages: [
            {
              stage: 1,
              label: 'Credit & Loans Committee / Treasurer Review',
              roles: ['treasurer', 'financial_secretary', 'secretary'],
              user_ids: []
            },
            {
              stage: 2,
              label: 'Management Committee / Chairman Final Approval',
              roles: ['chairman', 'president', 'admin', 'super_admin'],
              user_ids: []
            }
          ],
          bank_account_notice: {
            enabled: true,
            bank_name: 'ZENITH BANK',
            account_number: '1313473598',
            account_name: 'NAPPS MCS',
            display_seconds: 8
          },
          registration_form_config: {
            psn: { visible: false, required: false, label: 'NAPPS MCS Identification Number' },
            dateOfBirth: { visible: true, required: true, label: 'Date of Birth' },
            gender: { visible: true, required: true, label: 'Gender' },
            address: { visible: true, required: true, label: 'Residential Address' },
            facilityName: { visible: true, required: true, label: 'School Name' },
            position: { visible: true, required: true, label: 'Role in School (e.g. Proprietor)' },
            yearsOfExperience: { visible: false, required: false, label: 'Years of Experience' },
            monthlyIncome: { visible: true, required: false, label: 'Monthly Income Range' },
            facilityAddress: { visible: true, required: true, label: 'School Address' },
            initialSavings: { visible: true, required: true, label: 'Initial Monthly Savings (₦)' },
            initialInvestment: { visible: true, required: false, label: 'Initial Monthly Investment (₦)' },
            nextOfKin: { visible: true, required: false, label: 'Next of Kin Details' }
          }
        });
        console.log('✅ Initialized NAPPS MCS bye-law settings');
      } else {
        // Backfill mandatory ₦5,000 registration fee proof gate for existing NAPPS-MCS production config
        const existingVal = typeof existingNappsConfig.value === 'string'
          ? JSON.parse(existingNappsConfig.value)
          : (existingNappsConfig.value || {});
        if (existingVal.require_registration_fee_proof === undefined) {
          await tenantSettingsService.update(nappsTenantId, {
            require_registration_fee_proof: true,
            registration_fee: 5000,
            auto_deduct_registration_fee: false,
            monthly_admin_fee: existingVal.monthly_admin_fee ?? 1000,
            auto_deduct_monthly_admin_fee: existingVal.auto_deduct_monthly_admin_fee !== false
          });
          console.log('✅ Enabled mandatory ₦5,000 registration fee proof & General Fund settings for NAPPS MCS');
        }
      }
    } catch (nappsSettingsErr) {
      console.warn('⚠️ NAPPS settings seed notice:', nappsSettingsErr.message);
    }

    // Ensure Cooperative General Fund ledger table exists
    try {
      const cooperativeFundService = require('../services/cooperativeFundService');
      await cooperativeFundService.ensureTableReady();
    } catch (fundErr) {
      console.warn('⚠️ CooperativeRevenueEntry sync notice:', fundErr.message);
    }

    // Seed default school_lga custom field for NAPPS if missing
    try {
      const existingNappsField = await CustomField.findOne({
        where: { tenant_id: nappsTenantId, entity_type: 'User', field_key: 'school_lga' },
        skipTenant: true
      });
      if (!existingNappsField) {
        await CustomField.create({
          tenant_id: nappsTenantId,
          entity_type: 'User',
          field_name: 'Local Government Area (LGA)',
          field_key: 'school_lga',
          field_type: 'text',
          is_required: true
        }, { skipTenant: true });
      }
    } catch (nappsFieldErr) {
      console.warn('⚠️ NAPPS custom field seed notice:', nappsFieldErr.message);
    }

    const defaultPasswordHash = await bcrypt.hash('admin123', 10);

    // 3. Platform Super Admin (superadmin@platform.com)
    let platformAdmin = await PlatformAdmin.findOne({ where: { email: 'superadmin@platform.com' } });
    if (!platformAdmin) {
      await PlatformAdmin.create({
        name: 'Super Admin',
        email: 'superadmin@platform.com',
        password_hash: defaultPasswordHash,
        role: 'super_admin',
        status: 'active'
      });
      console.log('✅ Created platform superadmin (superadmin@platform.com / admin123)');
    }

    // 4. FMCK Admin User (FMCK-ADM-001 / fmcksmcs@gmail.com)
    let fmckApp = await MembershipApplication.findOne({
      where: { psn: 'FMCK-ADM-001' },
      skipTenant: true
    });
    if (!fmckApp) {
      fmckApp = await MembershipApplication.create({
        psn: 'FMCK-ADM-001',
        name: 'FMCK Administrator',
        email: 'fmcksmcs@gmail.com',
        phone: '08012345678',
        facility_name: 'Federal Medical Centre Kumo',
        next_of_kin_name: 'Next of Kin',
        next_of_kin_phone: '08012345679',
        status: 'approved',
        tenant_id: 'fmcksmcs',
        savings: 50000,
        investment: 50000
      }, { skipTenant: true });
      console.log('✅ Created FMCK Admin application (FMCK-ADM-001)');
    } else {
      await fmckApp.update({
        email: 'fmcksmcs@gmail.com',
        tenant_id: 'fmcksmcs',
        status: 'approved'
      }, { skipTenant: true });
    }

    let fmckUser = await User.findOne({
      where: { membership_application_id: fmckApp.id },
      skipTenant: true
    });
    if (!fmckUser) {
      fmckUser = await User.create({
        membership_application_id: fmckApp.id,
        tenant_id: 'fmcksmcs',
        password_hash: defaultPasswordHash,
        role: 'admin',
        status: 'active',
        is_default_password: true
      }, { skipTenant: true });
      console.log('✅ Created initial FMCK Admin user (FMCK-ADM-001)');
    } else {
      await fmckUser.update({
        tenant_id: 'fmcksmcs',
        status: 'active'
      }, { skipTenant: true });
      console.log('✅ Verified FMCK Admin account');
    }

    // 4b. FMCK Super Admin User (FMCK-SADM-001 / candsngltd@gmail.com)
    let fmckSuperApp = await MembershipApplication.findOne({
      where: { email: 'candsngltd@gmail.com' },
      skipTenant: true
    });
    if (!fmckSuperApp) {
      fmckSuperApp = await MembershipApplication.create({
        psn: 'FMCK-SADM-001',
        name: 'FMCK Super Admin',
        email: 'candsngltd@gmail.com',
        phone: '08012345670',
        facility_name: 'Federal Medical Centre Kumo',
        next_of_kin_name: 'Next of Kin',
        next_of_kin_phone: '08012345671',
        status: 'approved',
        tenant_id: 'fmcksmcs',
        savings: 50000,
        investment: 50000
      }, { skipTenant: true });
      console.log('✅ Created FMCK Super Admin application (candsngltd@gmail.com)');
    } else {
      await fmckSuperApp.update({
        tenant_id: 'fmcksmcs',
        status: 'approved'
      }, { skipTenant: true });
    }

    let fmckSuperUser = await User.findOne({
      where: { membership_application_id: fmckSuperApp.id },
      skipTenant: true
    });
    if (!fmckSuperUser) {
      fmckSuperUser = await User.create({
        membership_application_id: fmckSuperApp.id,
        tenant_id: 'fmcksmcs',
        password_hash: defaultPasswordHash,
        role: 'super_admin',
        status: 'active',
        is_default_password: true
      }, { skipTenant: true });
      console.log('✅ Created initial FMCK Super Admin user (candsngltd@gmail.com)');
    } else {
      await fmckSuperUser.update({
        tenant_id: 'fmcksmcs',
        role: 'super_admin',
        status: 'active'
      }, { skipTenant: true });
      console.log('✅ Verified FMCK Super Admin account');
    }

    // 4c. NAPPS Admin User (NAPPS-ADM-001) — created only if not present
    let nappsAdminApp = await MembershipApplication.findOne({
      where: { psn: 'NAPPS-ADM-001' },
      skipTenant: true
    });
    if (!nappsAdminApp) {
      nappsAdminApp = await MembershipApplication.create({
        psn: 'NAPPS-ADM-001',
        name: 'NAPPS Cooperative Administrator',
        email: 'admin@nappsmcs.org',
        phone: '08030000001',
        facility_name: 'NAPPS Gombe Secretariat',
        next_of_kin_name: 'Next of Kin',
        next_of_kin_phone: '08030000002',
        status: 'approved',
        tenant_id: nappsTenantId,
        savings: 0,
        investment: 0
      }, { skipTenant: true });
      console.log('✅ Created NAPPS Admin application (NAPPS-ADM-001)');
    }

    let nappsAdminUser = await User.findOne({
      where: { membership_application_id: nappsAdminApp.id },
      skipTenant: true
    });
    if (!nappsAdminUser) {
      nappsAdminUser = await User.create({
        membership_application_id: nappsAdminApp.id,
        tenant_id: nappsTenantId,
        password_hash: defaultPasswordHash,
        role: 'admin',
        status: 'active',
        is_default_password: true
      }, { skipTenant: true });
      console.log('✅ Created initial NAPPS Admin user (NAPPS-ADM-001 / admin123)');
    }

    // 5. Default Tenant Admin (ADM001 / admin@default.com)
    let defaultApp = await MembershipApplication.findOne({
      where: { psn: 'ADM001' },
      skipTenant: true
    });
    if (!defaultApp) {
      defaultApp = await MembershipApplication.create({
        psn: 'ADM001',
        name: 'Default Super Admin',
        email: 'admin@default.com',
        phone: '08000000000',
        facility_name: 'Main Secretariat',
        next_of_kin_name: 'Next of Kin',
        next_of_kin_phone: '08000000001',
        status: 'approved',
        tenant_id: 'default',
        savings: 100000,
        investment: 100000
      }, { skipTenant: true });
      console.log('✅ Created Default Admin application (ADM001)');
    }

    let defaultUser = await User.findOne({
      where: { membership_application_id: defaultApp.id },
      skipTenant: true
    });
    if (!defaultUser) {
      defaultUser = await User.create({
        membership_application_id: defaultApp.id,
        tenant_id: 'default',
        password_hash: defaultPasswordHash,
        role: 'super_admin',
        status: 'active',
        is_default_password: true
      }, { skipTenant: true });
      console.log('✅ Created initial Default Admin user (ADM001)');
    } else {
      await defaultUser.update({
        tenant_id: 'default',
        status: 'active'
      }, { skipTenant: true });
    }

    // 6. Seed Modules and Executive RBAC Permissions
    try {
      const { seedModulesAndRBAC } = require('./seedModulesAndRBAC');
      await seedModulesAndRBAC();
    } catch (rbacErr) {
      console.warn('⚠️ seedModulesAndRBAC notice:', rbacErr.message);
    }

    console.log('🎉 Default tenants and admin credentials successfully verified!');
  } catch (err) {
    console.error('⚠️ seedDefaults warning:', err.message);
  }
}

module.exports = seedDefaults;
