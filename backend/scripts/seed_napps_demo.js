require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { sequelize } = require('../db/connection');
const { Tenant, MembershipApplication, User, Contribution, CustomField, Settings } = require('../models');
const tenantSettingsService = require('../src/modules/settings/services/tenant-settings.service');

async function seedNappsDemo() {
  try {
    await sequelize.authenticate();
    const tenantId = 'napps-mcs';

    // 1. Upsert Tenant
    const tenantPayload = {
      id: tenantId,
      name: 'NAPPS Multipurpose Cooperative Society Limited (Gombe State)',
      domain: 'www.cooperative.nappsgombe.org',
      subdomain: 'napps',
      cooperative_type: 'conventional',
      status: 'active',
      theme: {
        primaryColor: '#0B5E28',
        secondaryColor: '#EAB308',
        logoUrl: '/napps-logo.jpg',
        customLogoUrl: '/napps-logo.jpg'
      },
      features: {
        landing_page: true,
        loans: true,
        layyah: false,
        expenses: true,
        profit_sharing: true,
        withdrawals: true
      }
    };

    let tenant = await Tenant.findByPk(tenantId);
    if (!tenant) {
      tenant = await Tenant.create(tenantPayload);
      console.log('✅ Created tenant napps-mcs');
    } else {
      await tenant.update(tenantPayload);
      console.log('✅ Updated tenant napps-mcs');
    }

    // 2. Configure Tenant Settings (NAPPS Bye-Law Version 3.0)
    await tenantSettingsService.update(tenantId, {
      cooperative_name: tenantPayload.name,
      cooperative_logo: '/napps-logo.jpg',
      address: 'Gombe State Chapter, Nigeria',
      contact_email: 'info@nappsmcs.demo',
      contribution_mode: 'member_self_upload',
      auto_generate_psn: true,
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
        psn: { visible: false, required: false, label: 'Membership No.' },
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
    console.log('✅ Configured napps-mcs bye-law settings (auto PSN, profile gate, NIN/BVN, 2-guarantor savings coverage)');

    // 3. Seed example dynamic custom field
    const existingField = await CustomField.findOne({
      where: { tenant_id: tenantId, entity_type: 'User', field_key: 'school_lga' },
      skipTenant: true
    });
    if (!existingField) {
      await CustomField.create({
        tenant_id: tenantId,
        entity_type: 'User',
        field_name: 'Local Government Area (LGA)',
        field_key: 'school_lga',
        field_type: 'text',
        is_required: true
      }, { skipTenant: true });
      console.log('✅ Added demo custom registration field: Local Government Area (LGA)');
    }

    const passwordHash = await bcrypt.hash('DemoPassword123!', 10);

    // 4. Seed Demo Admin (NAPPS-ADM-001)
    let adminApp = await MembershipApplication.findOne({ where: { psn: 'NAPPS-ADM-001' }, skipTenant: true });
    if (!adminApp) {
      adminApp = await MembershipApplication.create({
        psn: 'NAPPS-ADM-001',
        name: 'Abdulwasiu Abdurrahman (Admin)',
        email: 'admin@nappsmcs.demo',
        phone: '08030000001',
        facility_name: 'NAPPS Gombe Secretariat',
        next_of_kin_name: 'Next of Kin',
        next_of_kin_phone: '08030000002',
        status: 'approved',
        tenant_id: tenantId,
        savings: 25000,
        investment: 10000
      }, { skipTenant: true });
    }
    let adminUser = await User.findOne({ where: { membership_application_id: adminApp.id }, skipTenant: true });
    if (!adminUser) {
      adminUser = await User.create({
        membership_application_id: adminApp.id,
        tenant_id: tenantId,
        password_hash: passwordHash,
        role: 'admin',
        status: 'active',
        is_default_password: false
      }, { skipTenant: true });
      console.log('✅ Created Demo Admin: NAPPS-ADM-001 / DemoPassword123!');
    }

    // 4b. Seed Stage 1 Executive / Treasurer (NAPPS-TRS-001)
    let trsApp = await MembershipApplication.findOne({ where: { psn: 'NAPPS-TRS-001' }, skipTenant: true });
    if (!trsApp) {
      trsApp = await MembershipApplication.create({
        psn: 'NAPPS-TRS-001',
        name: 'Hajiya Zainab Umar (Treasurer / Credit Committee)',
        email: 'treasurer@nappsmcs.demo',
        phone: '08030000003',
        facility_name: 'NAPPS Gombe Secretariat',
        next_of_kin_name: 'Next of Kin',
        next_of_kin_phone: '08030000004',
        status: 'approved',
        tenant_id: tenantId,
        savings: 25000,
        investment: 10000
      }, { skipTenant: true });
    }
    let trsUser = await User.findOne({ where: { membership_application_id: trsApp.id }, skipTenant: true });
    if (!trsUser) {
      trsUser = await User.create({
        membership_application_id: trsApp.id,
        tenant_id: tenantId,
        password_hash: passwordHash,
        role: 'treasurer',
        status: 'active',
        is_default_password: false
      }, { skipTenant: true });
      console.log('✅ Created Stage 1 Executive (Treasurer): NAPPS-TRS-001 / DemoPassword123!');
    }

    // 5. Seed Demo Member (NAPPS-MEM-001)
    let memberApp = await MembershipApplication.findOne({ where: { psn: 'NAPPS-MEM-001' }, skipTenant: true });
    if (!memberApp) {
      memberApp = await MembershipApplication.create({
        psn: 'NAPPS-MEM-001',
        name: 'Amina Bello (Proprietor)',
        email: 'member@nappsmcs.demo',
        phone: '08030000011',
        facility_name: 'Al-Hikmah Academy Gombe',
        next_of_kin_name: 'Bello Musa',
        next_of_kin_phone: '08030000012',
        status: 'approved',
        tenant_id: tenantId,
        savings: 10000,
        investment: 5000,
        metadata: { school_lga: 'Gombe' }
      }, { skipTenant: true });
    }
    let memberUser = await User.findOne({ where: { membership_application_id: memberApp.id }, skipTenant: true });
    if (!memberUser) {
      memberUser = await User.create({
        membership_application_id: memberApp.id,
        tenant_id: tenantId,
        password_hash: passwordHash,
        role: 'member',
        status: 'active',
        is_default_password: false
      }, { skipTenant: true });
      console.log('✅ Created Demo Member: NAPPS-MEM-001 / DemoPassword123!');
    }

    // Backdate NAPPS-MEM-001 join date to 8 months ago so 6-month minimum membership duration is satisfied
    const eightMonthsAgo = new Date();
    eightMonthsAgo.setMonth(eightMonthsAgo.getMonth() - 8);
    const eightMonthsAgoIso = eightMonthsAgo.toISOString();
    await sequelize.query(
      'UPDATE membership_applications SET created_at = ? WHERE id = ?',
      { replacements: [eightMonthsAgoIso, memberApp.id] }
    );
    await sequelize.query(
      'UPDATE users SET created_at = ? WHERE id = ?',
      { replacements: [eightMonthsAgoIso, memberUser.id] }
    );

    // 6. Seed 8 months of approved contributions for Demo Member (NAPPS-MEM-001)
    const nowInit = new Date();
    for (let i = 8; i >= 1; i--) {
      const d = new Date(nowInit.getFullYear(), nowInit.getMonth() - i, 15);
      const m = d.getMonth() + 1;
      const y = d.getFullYear();
      const exists = await Contribution.findOne({
        where: { user_id: memberUser.id, tenant_id: tenantId, month: m, year: y }
      });
      if (!exists) {
        await Contribution.create({
          tenant_id: tenantId,
          user_id: memberUser.id,
          savings: 10000,
          investment: 5000,
          target_saving: 0,
          fixed_deposit: 0,
          share_capital: 0,
          total_amount: 15000,
          payment_method: 'bank_transfer',
          month: m,
          year: y,
          status: 'approved',
          approved_by: adminUser.id,
          approval_date: d,
          notes: 'Zenith Bank transfer verified (8-month history)'
        });
      }
    }
    const curMonthInit = nowInit.getMonth() + 1;
    const curYearInit = nowInit.getFullYear();
    const pendingCur = await Contribution.findOne({
      where: { user_id: memberUser.id, tenant_id: tenantId, month: curMonthInit, year: curYearInit }
    });
    if (!pendingCur) {
      await Contribution.create({
        tenant_id: tenantId,
        user_id: memberUser.id,
        savings: 12000,
        investment: 5000,
        target_saving: 0,
        fixed_deposit: 0,
        share_capital: 0,
        total_amount: 17000,
        payment_method: 'bank_transfer',
        month: curMonthInit,
        year: curYearInit,
        status: 'pending',
        notes: 'Pending receipt verification (Demo)'
      });
    }
    console.log('✅ Ensured 8-month membership duration & contribution history for NAPPS-MEM-001');

    // 7. Register Official NAPPS Bye-Law PDF in Settings
    const bylawFilename = 'napps_mcs_constitution_and_bylaws.pdf';
    const bylawPath = path.join(__dirname, '../uploads/bylaws', bylawFilename);
    if (fs.existsSync(bylawPath)) {
      const stat = fs.statSync(bylawPath);
      const bylawValue = {
        filename: bylawFilename,
        originalName: 'NAPPS_MCS_Constitution_and_Bye-Law.pdf',
        url: `/uploads/bylaws/${bylawFilename}`,
        size: stat.size,
        mimetype: 'application/pdf',
        uploadedAt: new Date().toISOString(),
        uploadedBy: adminUser.id
      };
      const existingBylaw = await Settings.findOne({
        where: { key: 'cooperative_bylaw', tenant_id: tenantId }
      });
      if (existingBylaw) {
        await existingBylaw.update({ value: bylawValue, category: 'general' });
      } else {
        await Settings.create({
          tenant_id: tenantId,
          key: 'cooperative_bylaw',
          value: bylawValue,
          category: 'general'
        });
      }
      console.log('✅ Registered NAPPS Bye-Law PDF in Settings');
    } else {
      console.warn('⚠️ Bye-Law PDF not found at:', bylawPath);
    }

    // 8. Seed Additional Active Members & Guarantors for Loan Testing
    const extraMembers = [
      {
        psn: 'NAPPS-MCS-0001',
        name: 'Ibrahim Musa (Guarantor 1)',
        email: 'ibrahim.musa@nappsmcs.demo',
        phone: '08030000021',
        facility_name: 'Fajr Model School Gombe',
        membership_category: 'napps_member',
        nin: '23456789012',
        savingsAmount: 35000,
        investmentAmount: 10000
      },
      {
        psn: 'NAPPS-MCS-0002',
        name: 'Fatima Usman (Guarantor 2)',
        email: 'fatima.usman@nappsmcs.demo',
        phone: '08030000022',
        facility_name: 'Crescent International Academy',
        membership_category: 'napps_member',
        nin: '34567890123',
        savingsAmount: 40000,
        investmentAmount: 15000
      },
      {
        psn: 'MCS-0001',
        name: 'Sadiq Abubakar (Non-NAPPS)',
        email: 'sadiq.abubakar@nappsmcs.demo',
        phone: '08030000023',
        facility_name: 'Independent Member',
        membership_category: 'non_napps_member',
        nin: '45678901234',
        savingsAmount: 25000,
        investmentAmount: 5000
      }
    ];

    const now = new Date();
    const curMonth = now.getMonth() + 1;
    const curYear = now.getFullYear();

    for (const m of extraMembers) {
      let app = await MembershipApplication.findOne({ where: { psn: m.psn }, skipTenant: true });
      if (!app) {
        app = await MembershipApplication.create({
          psn: m.psn,
          name: m.name,
          email: m.email,
          phone: m.phone,
          facility_name: m.facility_name,
          next_of_kin_name: 'Next of Kin',
          next_of_kin_phone: '08030000099',
          status: 'approved',
          tenant_id: tenantId,
          savings: m.savingsAmount,
          investment: m.investmentAmount,
          metadata: {
            membership_category: m.membership_category,
            profile_completed: true,
            bylaw_accepted: true,
            nin: m.nin
          }
        }, { skipTenant: true });
      }

      let usr = await User.findOne({ where: { membership_application_id: app.id }, skipTenant: true });
      if (!usr) {
        usr = await User.create({
          membership_application_id: app.id,
          tenant_id: tenantId,
          password_hash: passwordHash,
          role: 'member',
          status: 'active',
          is_default_password: false,
          metadata: {
            membership_category: m.membership_category,
            profile_completed: true,
            bylaw_accepted: true,
            nin: m.nin
          }
        }, { skipTenant: true });
      }

      await sequelize.query(
        'UPDATE membership_applications SET created_at = ? WHERE id = ?',
        { replacements: [eightMonthsAgoIso, app.id] }
      );
      await sequelize.query(
        'UPDATE users SET created_at = ? WHERE id = ?',
        { replacements: [eightMonthsAgoIso, usr.id] }
      );

      const contribCount = await Contribution.count({ where: { user_id: usr.id, tenant_id: tenantId } });
      if (contribCount === 0) {
        await Contribution.create({
          tenant_id: tenantId,
          user_id: usr.id,
          savings: m.savingsAmount,
          investment: m.investmentAmount,
          target_saving: 0,
          fixed_deposit: 0,
          share_capital: 0,
          total_amount: m.savingsAmount + m.investmentAmount,
          payment_method: 'bank_transfer',
          month: curMonth,
          year: curYear,
          status: 'approved',
          approved_by: adminUser.id,
          approval_date: new Date(),
          notes: 'Seeded approved savings for loan/guarantor testing'
        });
      }
      console.log(`✅ Seeded active member ${m.psn} (${m.name}) with ₦${m.savingsAmount.toLocaleString()} savings / DemoPassword123!`);
    }

    console.log('🎉 NAPPS MCS demo tenant ready!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error seeding NAPPS MCS demo:', err);
    process.exit(1);
  }
}

seedNappsDemo();
