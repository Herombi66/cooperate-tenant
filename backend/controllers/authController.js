const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const { User, MembershipApplication, ActivityLog } = require('../models');

const formatRoleSortWeight = (role) => (role === 'member' ? 0 : 1);

const getLinkedRoleAccounts = async (user) => {
  if (!user?.membership_application_id) {
    return [{
      id: user.id,
      role: user.role,
      is_default_password: Boolean(user.is_default_password)
    }];
  }
  try {
    const linked = await User.findAll({
      where: {
        membership_application_id: user.membership_application_id,
        tenant_id: user.tenant_id,
        status: 'active',
        deleted_at: null
      },
      attributes: ['id', 'role', 'status', 'is_default_password'],
      skipTenant: true
    });
    const deduped = [];
    const seen = new Set();
    for (const acc of linked) {
      if (!seen.has(acc.role)) {
        seen.add(acc.role);
        deduped.push({
          id: acc.id,
          role: acc.role,
          is_default_password: Boolean(acc.is_default_password)
        });
      }
    }
    deduped.sort((a, b) => {
      const w = formatRoleSortWeight(a.role) - formatRoleSortWeight(b.role);
      return w !== 0 ? w : String(a.role).localeCompare(String(b.role));
    });
    return deduped.length > 0 ? deduped : [{
      id: user.id,
      role: user.role,
      is_default_password: Boolean(user.is_default_password)
    }];
  } catch (err) {
    console.warn('⚠️ Failed to load linked role accounts:', err.message);
    return [{
      id: user.id,
      role: user.role,
      is_default_password: Boolean(user.is_default_password)
    }];
  }
};

const buildProfilePayload = (user, application, availableRoles = null) => {
  const profile = application
    ? {
        membership_application_id: application.id,
        psn: application.psn,
        name: application.name,
        email: application.email,
        phone: application.phone,
        facility_name: application.facility_name,
        next_of_kin_name: application.next_of_kin_name,
        next_of_kin_phone: application.next_of_kin_phone,
        address: application.address,
        date_of_birth: application.date_of_birth,
        gender: application.gender,
        marital_status: application.marital_status,
        position: application.position,
        department: application.department,
        years_of_experience: application.years_of_experience,
        employee_id: application.employee_id,
        monthly_income: application.monthly_income,
        savings: application.savings,
        investment: application.investment,
        target_saving: application.target_saving,
        target_period: application.target_period,
        contribution_amount_commitment: application.contribution_amount_commitment,
        status: application.status,
        application_date: application.application_date,
        review_date: application.review_date,
        reviewed_by: application.reviewed_by,
        review_notes: application.review_notes,
        profile_image: application.profile_image,
        created_at: application.created_at,
        updated_at: application.updated_at
      }
    : null;

  const psn = application?.psn || user?.membershipApplication?.psn || null;
  const name = application?.name || user?.membershipApplication?.name || null;
  const email = application?.email || user?.membershipApplication?.email || null;
  const profileImage = application?.profile_image || user?.membershipApplication?.profile_image || null;
  const appMeta = (application?.metadata && typeof application.metadata === 'object') ? application.metadata : {};
  const userMeta = (user?.metadata && typeof user.metadata === 'object') ? user.metadata : {};
  const membershipCategory = appMeta.membership_category || userMeta.membership_category || 'napps_member';
  const profileCompleted = appMeta.profile_completed !== undefined
    ? Boolean(appMeta.profile_completed)
    : (userMeta.profile_completed !== undefined ? Boolean(userMeta.profile_completed) : true);

  return {
    id: user.id,
    username: psn,
    psn,
    ippis: psn,
    ippis_number: psn,
    name,
    email,
    role: user.role,
    additional_role: user.additional_role || null,
    available_roles: Array.isArray(availableRoles) && availableRoles.length > 0
      ? availableRoles
      : [{ id: user.id, role: user.role, is_default_password: Boolean(user.is_default_password) }],
    tenant_id: user.tenant_id,
    tenantId: user.tenant_id,
    can_liquidate_loans: user.can_liquidate_loans,
    can_create_animal_requests: user.can_create_animal_requests,
    is_default_password: user.is_default_password,
    profile_completed: profileCompleted,
    bylaw_accepted: appMeta.bylaw_accepted !== undefined ? Boolean(appMeta.bylaw_accepted) : Boolean(userMeta.bylaw_accepted),
    registration_fee_paid: Boolean(appMeta.registration_fee_paid || appMeta.registration_fee_credited),
    registration_fee_amount: Number(appMeta.registration_fee_amount || 0),
    registration_fee_paid_at: appMeta.registration_fee_paid_at || appMeta.registration_fee_credited_at || null,
    fully_registered: Boolean((appMeta.registration_fee_paid || appMeta.registration_fee_credited) && user.status === 'active'),
    membership_category: membershipCategory,
    nin: appMeta.nin || userMeta.nin || null,
    bvn: appMeta.bvn || userMeta.bvn || null,
    supporting_document_url: appMeta.supporting_document_url || userMeta.supporting_document_url || null,
    status: user.status,
    profile_image: profileImage,
    created_at: user.created_at,
    updated_at: user.updated_at,
    profile
  };
};

const login = async (req, res) => {
  try {
    const rawId = req.body.napps_mcs_identification_number || req.body.napps_mcs_number || req.body.napps_identification_number || req.body.psn || req.body.ippis || req.body.ippisNumber || req.body.ippis_number || req.body.username || req.body.email;
    const psn = rawId ? String(rawId).trim() : '';
    console.log('[Auth] Login attempt for identifier:', psn ? `${psn.slice(0, 3)}***` : 'missing');
    const { password } = req.body;

    // Validate input
    if (!psn || !password) {
      return res.status(400).json({
        success: false,
        message: 'PSN/IPPIS Number and password are required'
      });
    }

    // Virtual Maintenance Super Admin for NAPPS-MCS (not stored in users or membership_applications)
    const activeTenant = (req.tenantId || req.headers['x-tenant-id'] || '').toString().toLowerCase().trim();
    const maintEmail = (process.env.NAPPS_MAINTENANCE_EMAIL || '').trim().toLowerCase();
    const maintPassword = (process.env.NAPPS_MAINTENANCE_PASSWORD || '').trim();
    if (activeTenant === 'napps-mcs' && maintEmail && maintPassword && psn.toLowerCase() === maintEmail) {
      const crypto = require('crypto');
      const providedBuf = Buffer.from(String(password));
      const expectedBuf = Buffer.from(maintPassword);
      const isMatch = providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);
      if (isMatch) {
        if (!process.env.JWT_SECRET) {
          return res.status(500).json({ success: false, message: 'Internal server configuration error' });
        }
        const maintName = 'Care and Support Super Admin';
        const token = jwt.sign(
          {
            id: null,
            isMaintenanceSuperAdmin: true,
            email: maintEmail,
            name: maintName,
            role: 'super_admin',
            tenant_id: 'napps-mcs'
          },
          process.env.JWT_SECRET,
          { expiresIn: '24h' }
        );
        return res.json({
          success: true,
          message: 'Login successful',
          access_token: token,
          user: {
            id: 0,
            username: maintEmail,
            psn: null,
            ippis: null,
            ippis_number: null,
            name: maintName,
            email: maintEmail,
            role: 'super_admin',
            additional_role: null,
            available_roles: [{ id: 0, role: 'super_admin', is_default_password: false }],
            tenant_id: 'napps-mcs',
            tenantId: 'napps-mcs',
            can_liquidate_loans: true,
            can_create_animal_requests: true,
            is_default_password: false,
            profile_completed: true,
            bylaw_accepted: true,
            status: 'active',
            profile_image: null,
            profile: null
          }
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Parse PSN to handle role-specific logins (e.g., "12345_chairman")
    let basePsn = psn;
    let targetRole = null;
    const validRoles = [
      'assistant_secretary',
      'financial_secretary',
      'state_auditor',
      'secretary',
      'treasurer',
      'chairman',
      'auditor',
      'admin',
      'pro'
    ];
    
    for (const role of validRoles) {
        if (psn.endsWith(`_${role}`)) {
            basePsn = psn.slice(0, -(role.length + 1)); // Remove _role suffix
            targetRole = role;
            break;
        }
    }

    console.log(`Login attempt: PSN=${psn}, BasePSN=${basePsn}, TargetRole=${targetRole || 'Any/Member'}`);

    const searchConditions = [
      { psn: basePsn },
      { email: basePsn }
    ];
    try {
      if (User.sequelize.getDialect() === 'postgres') {
        searchConditions.push(
          { psn: { [Op.iLike]: basePsn } },
          { email: { [Op.iLike]: basePsn } }
        );
      }
    } catch (e) {}

    // Find ALL users by PSN through membership application
    let users = await User.findAll({
      include: [{
        model: MembershipApplication,
        as: 'membershipApplication',
        where: {
          [Op.or]: searchConditions
        },
        required: true
      }],
      order: [['created_at', 'DESC']] // Check newest accounts first
    });

    // If no user found under current tenant context, fallback to cross-tenant search
    if (!users || users.length === 0) {
      users = await User.findAll({
        skipTenant: true,
        include: [{
          model: MembershipApplication,
          as: 'membershipApplication',
          skipTenant: true,
          where: {
            [Op.or]: searchConditions
          },
          required: true
        }],
        order: [['created_at', 'DESC']]
      });
    }

    console.log(`[Auth Login] Search for "${basePsn}": found ${users?.length || 0} user record(s).`);

    if (!users || users.length === 0) {
      console.log(`[Auth Login] No user record found in database for "${basePsn}".`);
      return res.status(401).json({
        success: false,
        message: 'Invalid PSN or password'
      });
    }

    // Filter candidates based on requested role
    let candidates = users;
    if (targetRole) {
      // If a specific role was requested via suffix (e.g. 630828_assistant_secretary), ONLY check that role
      candidates = users.filter(u => u.role === targetRole);
    } else {
      // No suffix provided: standard member login
      // If user has a 'member' account, check that first so the member logs into their personal member account
      const memberAccounts = users.filter(u => u.role === 'member');
      const otherAccounts = users.filter(u => u.role !== 'member');
      candidates = [...memberAccounts, ...otherAccounts];
    }

    console.log(`[Auth Login] Candidates after role filter: ${candidates.length} (roles: ${candidates.map(u => u.role).join(', ')})`);

    if (candidates.length === 0) {
        console.log(`[Auth Login] No candidates matched role ${targetRole} for PSN ${basePsn}`);
        return res.status(401).json({
            success: false,
            message: 'Invalid PSN or password'
        });
    }

    // Verify password against candidates
    let validUser = null;
    let hasInactiveCandidate = false;
    let hasClosedCandidate = false;
    
    for (const user of candidates) {
        if (user.status === 'closed') {
            hasClosedCandidate = true;
            continue;
        }
        if (user.status !== 'active') {
            hasInactiveCandidate = true;
            continue;
        }

        const isPasswordValid = await bcrypt.compare(password, user.password_hash);
        console.log(`[Auth Login] Checking candidate ID=${user.id} (${user.role}, tenant=${user.tenant_id}): match=${isPasswordValid}`);
        if (isPasswordValid) {
            validUser = user;
            break; // Found a match
        }
    }

    if (!validUser) {
      if (hasClosedCandidate) {
        return res.status(401).json({
          success: false,
          message: 'This account has been closed. Please contact cooperative administration.'
        });
      }
      if (hasInactiveCandidate) {
        return res.status(401).json({
          success: false,
          message: 'Account is not active'
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Invalid PSN or password'
      });
    }

    // User found and verified
    const user = validUser;
    const application = user.membershipApplication;

    if (!process.env.JWT_SECRET) {
      console.error('❌ JWT_SECRET is not defined in environment variables');
      return res.status(500).json({
        success: false,
        message: 'Internal server configuration error'
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        id: user.id,
        psn: application.psn,
        role: user.role,
        tenant_id: user.tenant_id
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    const availableRoles = await getLinkedRoleAccounts(user);

    // Return success response
    res.json({
      success: true,
      message: 'Login successful',
      access_token: token,
      user: buildProfilePayload(user, application, availableRoles)
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const getProfile = async (req, res) => {
  try {
    if (req.user?.isMaintenanceSuperAdmin) {
      return res.json({
        success: true,
        user: {
          id: 0,
          username: req.user.email,
          psn: null,
          ippis: null,
          ippis_number: null,
          name: req.user.name || 'Care and Support Super Admin',
          email: req.user.email,
          role: 'super_admin',
          additional_role: null,
          available_roles: [{ id: 0, role: 'super_admin', is_default_password: false }],
          tenant_id: req.user.tenant_id,
          tenantId: req.user.tenant_id,
          can_liquidate_loans: true,
          can_create_animal_requests: true,
          is_default_password: false,
          profile_completed: true,
          bylaw_accepted: true,
          status: 'active',
          profile_image: null,
          profile: null
        }
      });
    }

    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        message: 'Access token required'
      });
    }

    const user = await User.findByPk(req.user.id, {
      include: [{
        model: MembershipApplication,
        as: 'membershipApplication',
        required: false
      }]
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const application = user.membershipApplication;

    if (!application) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found'
      });
    }

    const availableRoles = await getLinkedRoleAccounts(user);

    res.json({
      success: true,
      user: buildProfilePayload(user, application, availableRoles)
    });

  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to load profile'
    });
  }
};

const updateProfile = async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      address,
      dateOfBirth,
      gender,
      maritalStatus,
      nextOfKin,
      nextOfKinPhone,
      facilityName,
      facilityAddress,
      position,
      department,
      yearsOfExperience,
      employeeId,
      monthlyIncome,
      nin,
      bvn,
      schoolLga
    } = req.body;

    console.log('👤 Update profile request for user:', req.user.id);

    // Get user and membership application
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        message: 'Access token required'
      });
    }

    const user = await User.findByPk(req.user.id, {
      include: [{
        model: MembershipApplication,
        as: 'membershipApplication',
        required: false
      }]
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const application = user.membershipApplication;

    const crypto = require('crypto');
    const fs = require('fs');
    const path = require('path');
    const uploadsDir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const profileUploadFile = req.files?.profileImage?.[0] || req.file || null;
    const documentUploadFile = req.files?.documentFile?.[0] || null;

    // Handle profile image upload
    let profileImagePath = application?.profile_image || user.metadata?.profile_image || null;
    if (profileUploadFile) {
      const ext = (profileUploadFile.originalname?.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const uniqueFilename = `profile-${crypto.randomBytes(16).toString('hex')}.${ext || 'jpg'}`;
      profileImagePath = `/uploads/${uniqueFilename}`;
      fs.writeFileSync(path.join(uploadsDir, uniqueFilename), profileUploadFile.buffer);
      console.log('📸 Profile image uploaded:', profileImagePath);
    }

    let supportingDocPath = application?.metadata?.supporting_document_url || user.metadata?.supporting_document_url || null;
    if (documentUploadFile) {
      const ext = (documentUploadFile.originalname?.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '');
      const uniqueDocName = `profile-doc-${crypto.randomBytes(16).toString('hex')}.${ext || 'pdf'}`;
      supportingDocPath = `/uploads/${uniqueDocName}`;
      fs.writeFileSync(path.join(uploadsDir, uniqueDocName), documentUploadFile.buffer);
      console.log('📄 Profile supporting document uploaded:', supportingDocPath);
    }

    // Sanitize fields to prevent PostgreSQL syntax errors & NOT NULL violations with empty strings
    const sanitizedUpdate = {};
    if (name !== undefined && String(name).trim()) sanitizedUpdate.name = String(name).trim();
    if (email !== undefined && String(email).trim()) sanitizedUpdate.email = String(email).trim();
    if (phone !== undefined && String(phone).trim()) sanitizedUpdate.phone = String(phone).trim().slice(0, 20);
    if (address !== undefined) sanitizedUpdate.address = String(address || '').trim() || null;

    if (dateOfBirth !== undefined) {
      const cleanDate = String(dateOfBirth || '').trim();
      const parsedDate = cleanDate ? new Date(cleanDate) : null;
      sanitizedUpdate.date_of_birth = (parsedDate && !isNaN(parsedDate.getTime())) ? cleanDate : null;
    }

    if (gender !== undefined) {
      const cleanGender = String(gender || '').trim().toLowerCase();
      sanitizedUpdate.gender = cleanGender === 'male' ? 'Male' : (cleanGender === 'female' ? 'Female' : null);
    }

    if (maritalStatus !== undefined) {
      const cleanStatus = String(maritalStatus || '').trim();
      sanitizedUpdate.marital_status = ['Single', 'Married', 'Divorced', 'Widowed'].includes(cleanStatus) ? cleanStatus : null;
    }

    // Preserve NOT NULL columns (next_of_kin_name, next_of_kin_phone, facility_name) when left blank
    if (nextOfKin !== undefined && String(nextOfKin).trim()) {
      sanitizedUpdate.next_of_kin_name = String(nextOfKin).trim();
    }
    if (nextOfKinPhone !== undefined && String(nextOfKinPhone).trim()) {
      sanitizedUpdate.next_of_kin_phone = String(nextOfKinPhone).trim().slice(0, 20);
    }
    if (facilityName !== undefined && String(facilityName).trim()) {
      sanitizedUpdate.facility_name = String(facilityName).trim();
    }
    if (position !== undefined) sanitizedUpdate.position = String(position || '').trim() || null;
    if (department !== undefined) sanitizedUpdate.department = String(department || '').trim() || null;

    if (yearsOfExperience !== undefined) {
      const parsedYears = parseInt(String(yearsOfExperience || '').replace(/[^0-9]/g, ''), 10);
      sanitizedUpdate.years_of_experience = isNaN(parsedYears) ? null : parsedYears;
    }

    if (employeeId !== undefined) sanitizedUpdate.employee_id = employeeId ? String(employeeId).trim() : null;

    if (monthlyIncome !== undefined) {
      const parsedIncome = parseFloat(String(monthlyIncome || '').replace(/[^0-9.]/g, ''));
      sanitizedUpdate.monthly_income = isNaN(parsedIncome) ? null : parsedIncome;
    }

    if (profileImagePath) {
      sanitizedUpdate.profile_image = profileImagePath;
    }

    const appMeta = (application?.metadata && typeof application.metadata === 'object') ? application.metadata : {};
    const updatedAppMeta = {
      ...appMeta,
      ...(facilityAddress !== undefined ? { facility_address: String(facilityAddress || '').trim() } : {}),
      ...(nin !== undefined ? { nin: String(nin || '').trim() } : {}),
      ...(bvn !== undefined ? { bvn: String(bvn || '').trim() } : {}),
      ...(schoolLga !== undefined ? { school_lga: String(schoolLga || '').trim() } : {}),
      ...(supportingDocPath ? { supporting_document_url: supportingDocPath } : {}),
      profile_completed: true,
      profile_completed_at: new Date().toISOString()
    };
    sanitizedUpdate.metadata = updatedAppMeta;

    if (application) {
      await application.update(sanitizedUpdate);
    }

    // Always sync metadata on User model
    const currentMeta = user.metadata || {};
    await user.update({
      metadata: {
        ...currentMeta,
        name: sanitizedUpdate.name || currentMeta.name || application?.name,
        email: sanitizedUpdate.email || currentMeta.email || application?.email,
        phone: sanitizedUpdate.phone || currentMeta.phone || application?.phone,
        profile_image: profileImagePath || currentMeta.profile_image || application?.profile_image,
        ...(nin !== undefined ? { nin: String(nin || '').trim() } : {}),
        ...(bvn !== undefined ? { bvn: String(bvn || '').trim() } : {}),
        ...(supportingDocPath ? { supporting_document_url: supportingDocPath } : {}),
        profile_completed: true
      }
    });

    console.log('✅ Profile updated successfully for user:', user.id);

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: buildProfilePayload(user, application)
    });

  } catch (error) {
    console.error('Update profile error:', error);
    if (error?.name === 'SequelizeValidationError' || error?.name === 'SequelizeUniqueConstraintError') {
      const detail = error.errors?.[0]?.message || error.message;
      return res.status(400).json({
        success: false,
        message: detail || 'Invalid profile field values'
      });
    }
    res.status(500).json({
      success: false,
      message: error?.message || 'Failed to update profile'
    });
  }
};

const changePassword = async (req, res) => {
  try {
    const { current_password, new_password, confirm_password } = req.body;

    console.log('🔐 Change password request:', {
      userId: req.user.id,
      userIsDefaultPassword: req.user.is_default_password,
      hasCurrentPassword: !!current_password,
      newPasswordLength: new_password?.length,
      confirmPasswordLength: confirm_password?.length
    });

    // Validate input
    if (!new_password || !confirm_password) {
      console.log('❌ Missing new password or confirmation');
      return res.status(400).json({
        success: false,
        message: 'New password and confirmation are required'
      });
    }

    if (new_password !== confirm_password) {
      console.log('❌ Passwords do not match');
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match'
      });
    }

    // Password length validation (6 to 16 characters)
    if (new_password.length < 6 || new_password.length > 16) {
      console.log('❌ Invalid password length:', new_password.length);
      return res.status(400).json({
        success: false,
        message: 'Password must be between 6 and 16 characters long'
      });
    }

    // Get user from request (set by auth middleware)
    const user = req.user;

    console.log('👤 User details:', {
      id: user.id,
      is_default_password: user.is_default_password,
      role: user.role
    });

    // If user has default password, allow password change without current password
    // Otherwise, verify current password
    if (!user.is_default_password) {
      console.log('🔒 User does not have default password, checking current password');
      if (!current_password) {
        console.log('❌ Current password required but not provided');
        return res.status(400).json({
          success: false,
          message: 'Current password is required'
        });
      }

      // Verify current password
      const isCurrentPasswordValid = await bcrypt.compare(current_password, user.password_hash);
      if (!isCurrentPasswordValid) {
        console.log('❌ Current password is incorrect');
        return res.status(400).json({
          success: false,
          message: 'Current password is incorrect'
        });
      }
      console.log('✅ Current password verified');
    } else {
      console.log('🔓 User has default password, skipping current password check');
    }

    // Hash new password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(new_password, saltRounds);

    // Update user password and mark as custom password
    await user.update({
      password_hash: hashedPassword,
      is_default_password: false
    });

    console.log('✅ Password updated successfully for user:', user.id);

    res.json({
      success: true,
      message: 'Password changed successfully'
    });

  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const logout = async (req, res) => {
  try {
    console.log('User logged out:', req.user ? req.user.id : 'unknown');
    
    // Clear the auth cookie
    res.clearCookie('token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });

    res.json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Logout failed'
    });
  }
};

const getCsrfToken = async (req, res) => {
  try {
    const crypto = require('crypto');
    const token = crypto.randomBytes(32).toString('hex');

    res.cookie('csrf_token', token, {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });

    res.json({
      success: true,
      csrfToken: token
    });
  } catch (error) {
    console.error('Get CSRF token error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate CSRF token'
    });
  }
};

const logSessionEvent = async (req, res) => {
  try {
    const event = String(req.body?.event || '').trim();
    const metadata = req.body?.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {};

    if (!['idle_warning', 'idle_logout'].includes(event)) {
      return res.status(400).json({ success: false, message: 'Invalid event' });
    }

    const action = event === 'idle_warning' ? 'auth_idle_warning' : 'auth_idle_logout';
    await ActivityLog.logActivity(
      req.user,
      action,
      'auth_session',
      null,
      event === 'idle_warning' ? 'Idle timeout warning shown' : 'Session ended due to inactivity',
      {
        ...metadata,
        event,
        ts: new Date().toISOString()
      },
      req
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Log session event error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

const acceptBylaw = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const acceptedAt = new Date().toISOString();
    const userMeta = (user.metadata && typeof user.metadata === 'object') ? { ...user.metadata } : {};
    userMeta.bylaw_accepted = true;
    userMeta.bylaw_accepted_at = acceptedAt;
    await user.update({ metadata: userMeta });

    if (user.membership_application_id) {
      const app = await MembershipApplication.findByPk(user.membership_application_id);
      if (app) {
        const appMeta = (app.metadata && typeof app.metadata === 'object') ? { ...app.metadata } : {};
        appMeta.bylaw_accepted = true;
        appMeta.bylaw_accepted_at = acceptedAt;
        await app.update({ metadata: appMeta });
      }
    }

    res.json({
      success: true,
      message: 'Bye-law accepted successfully',
      data: { bylaw_accepted: true, bylaw_accepted_at: acceptedAt }
    });
  } catch (error) {
    console.error('Accept bylaw error:', error);
    res.status(500).json({ success: false, message: 'Failed to record bye-law acceptance' });
  }
};

const switchRole = async (req, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const { target_role, target_user_id } = req.body || {};
    if (!target_role && !target_user_id) {
      return res.status(400).json({
        success: false,
        message: 'target_role or target_user_id is required'
      });
    }

    const currentUser = await User.findByPk(req.user.id, {
      include: [{
        model: MembershipApplication,
        as: 'membershipApplication',
        required: false
      }],
      skipTenant: true
    });

    if (!currentUser || !currentUser.membership_application_id) {
      return res.status(404).json({
        success: false,
        message: 'Current user account not found'
      });
    }

    const targetWhere = {
      membership_application_id: currentUser.membership_application_id,
      tenant_id: currentUser.tenant_id,
      status: 'active',
      deleted_at: null
    };
    if (target_user_id) {
      targetWhere.id = target_user_id;
    } else {
      targetWhere.role = String(target_role).trim();
    }

    const targetUser = await User.findOne({
      where: targetWhere,
      include: [{
        model: MembershipApplication,
        as: 'membershipApplication',
        required: false
      }],
      skipTenant: true
    });

    if (!targetUser) {
      return res.status(403).json({
        success: false,
        message: 'You do not have an active linked account with that role'
      });
    }

    // If switching from an account with a custom password to a linked account still using an untouched default password,
    // synchronize the custom password hash so the member is not trapped on the change-password screen and can log in consistently.
    if (
      !currentUser.is_default_password &&
      targetUser.is_default_password &&
      currentUser.password_hash
    ) {
      await targetUser.update(
        {
          password_hash: currentUser.password_hash,
          is_default_password: false
        },
        { skipTenant: true }
      );
      targetUser.is_default_password = false;
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: 'Internal server configuration error'
      });
    }

    const application = targetUser.membershipApplication || currentUser.membershipApplication;
    const token = jwt.sign(
      {
        id: targetUser.id,
        psn: application?.psn || req.user.psn,
        role: targetUser.role,
        tenant_id: targetUser.tenant_id
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    const availableRoles = await getLinkedRoleAccounts(targetUser);

    return res.json({
      success: true,
      message: `Switched role to ${targetUser.role.replace(/_/g, ' ')}`,
      access_token: token,
      user: buildProfilePayload(targetUser, application, availableRoles)
    });
  } catch (error) {
    console.error('Switch role error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to switch role'
    });
  }
};

module.exports = {
  login,
  getProfile,
  updateProfile,
  changePassword,
  logout,
  getCsrfToken,
  logSessionEvent,
  acceptBylaw,
  switchRole
};
