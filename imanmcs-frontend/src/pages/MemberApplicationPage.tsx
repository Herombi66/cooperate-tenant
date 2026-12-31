import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { User, Briefcase, FileText, CheckCircle, Upload, AlertTriangle, Landmark, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useTenant } from '../contexts/TenantContext';
import { FmcksApplicationForm } from '../components/FmcksApplicationForm';

export const MemberApplicationPage: React.FC = () => {
  const { tenant } = useTenant();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tenantSlug = (searchParams.get('tenant') || tenant?.id || '').toLowerCase();

  if (tenantSlug === 'fmcksmcs' || tenantSlug === 'fmck') {
    return (
      <div className="min-h-screen bg-slate-100/70 py-8 px-4 sm:px-6 cursor-default">
        <FmcksApplicationForm />
      </div>
    );
  }

  const [customFields, setCustomFields] = useState<any[]>([]);
  const autoGeneratePsn = Boolean(tenant?.settings?.auto_generate_psn) || tenantSlug === 'napps-mcs';
  const requiresRegFeeProof = Boolean(tenant?.settings?.require_registration_fee_proof) || tenantSlug === 'napps-mcs';
  const allowNonNappsRegistration = tenant?.settings?.allow_non_napps_registration !== false;
  const currencySymbol = tenant?.settings?.currency_symbol || '₦';
  const registrationFeeAmount = Number(tenant?.settings?.registration_fee ?? (tenantSlug === 'napps-mcs' ? 5000 : 2000)) || 5000;
  const registrationFee = (!requiresRegFeeProof && tenant?.settings?.auto_deduct_registration_fee !== false)
    ? Number(tenant?.settings?.registration_fee ?? 2000)
    : 0;
  const monthlyAdminFee = tenant?.settings?.auto_deduct_monthly_admin_fee !== false
    ? Number(tenant?.settings?.monthly_admin_fee ?? 1000)
    : 0;
  const bankNotice = tenant?.settings?.bank_account_notice;
  const [membershipCategory, setMembershipCategory] = useState<'napps_member' | 'non_napps_member'>('napps_member');
  const [regReceiptFile, setRegReceiptFile] = useState<File | null>(null);
  const [regReceiptPreview, setRegReceiptPreview] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{ psn: string; id: any; category: string } | null>(null);

  const handleRegReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Invalid file type. Please upload a JPG, PNG, or PDF receipt.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Receipt file is too large. Maximum allowed size is 5MB.');
      e.target.value = '';
      return;
    }
    setRegReceiptFile(file);
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setRegReceiptPreview(url);
    } else {
      setRegReceiptPreview(null);
    }
  };

  useEffect(() => {
    if (!allowNonNappsRegistration && membershipCategory === 'non_napps_member') {
      setMembershipCategory('napps_member');
    }
  }, [allowNonNappsRegistration, membershipCategory]);
  const [formData, setFormData] = useState({
    personalInfo: {
      psn: '',
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      dateOfBirth: '',
      gender: '',
      maritalStatus: '',
      address: '',
      city: '',
      state: 'Gombe',
      nationality: 'Nigerian'
    },
    professionalInfo: {
      facilityName: '',
      facilityAddress: '',
      position: '',
      yearsOfExperience: '',
      monthlyIncome: '',
      employmentType: ''
    },
    cooperativeInfo: {
      referredBy: '',
      initialSavings: '',
      initialInvestment: '',
      targetSavings: '',
      reasonForJoining: ''
    },
    customFields: {} as Record<string, any>
  });

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const fetchCustomFields = async () => {
      try {
        const response = await api.get('/custom-fields?entity_type=User');
        if (response.data?.success) {
          setCustomFields(response.data.fields);
          // Initialize formData.customFields with default values
          const initialCustomFields: Record<string, any> = {};
          response.data.fields.forEach((field: any) => {
            initialCustomFields[field.field_key] = '';
          });
          setFormData(prev => ({
            ...prev,
            customFields: { ...initialCustomFields, ...prev.customFields }
          }));
        }
      } catch (error) {
        console.error('Failed to fetch custom fields:', error);
      }
    };
    fetchCustomFields();
  }, []);

  const normalizePsn = (value: string) => value.trim().toUpperCase();
  const isValidPsn = (value: string) => /^[A-Z0-9]{5,20}$/.test(normalizePsn(value));

  const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
  const normalizePhone = (value: string) => String(value || '').replace(/[^\d]/g, '');
  const isValidPhone = (value: string) => {
    const digits = normalizePhone(value);
    return digits.length >= 11 && digits.length <= 15;
  };

  const regConfig = tenant?.settings?.registration_form_config || {};
  const isFieldVisible = (key: string) => regConfig[key]?.visible !== false;
  const isFieldRequired = (key: string, defaultReq = true) =>
    isFieldVisible(key) && (regConfig[key]?.required ?? defaultReq);
  const getFieldLabel = (key: string, defaultLabel: string) =>
    regConfig[key]?.label && String(regConfig[key].label).trim()
      ? String(regConfig[key].label).trim()
      : defaultLabel;

  const validateCurrentStep = (step: number) => {
    const { personalInfo, professionalInfo, cooperativeInfo } = formData;

    if (step === 1) {
      if (!personalInfo.firstName.trim()) return toast.error('Please enter your first name'), false;
      if (!personalInfo.lastName.trim()) return toast.error('Please enter your last name'), false;
      if (!autoGeneratePsn) {
        if (isFieldRequired('psn')) {
          if (!personalInfo.psn.trim()) return toast.error(`Please enter your ${getFieldLabel('psn', 'PSN')}`), false;
          if (!isValidPsn(personalInfo.psn)) return toast.error(`${getFieldLabel('psn', 'PSN')} must be 5-20 characters and contain only letters and numbers`), false;
        } else if (isFieldVisible('psn') && personalInfo.psn.trim() && !isValidPsn(personalInfo.psn)) {
          return toast.error(`${getFieldLabel('psn', 'PSN')} must be 5-20 characters and contain only letters and numbers`), false;
        }
      }
      if (!personalInfo.email.trim() || !isValidEmail(personalInfo.email)) return toast.error('Please enter a valid email address'), false;
      if (!personalInfo.phone.trim() || !isValidPhone(personalInfo.phone)) return toast.error('Please enter a valid phone number (at least 11 digits)'), false;
      if (isFieldRequired('dateOfBirth') && !personalInfo.dateOfBirth) return toast.error(`Please select your ${getFieldLabel('dateOfBirth', 'date of birth')}`), false;
      if (isFieldRequired('gender') && !personalInfo.gender) return toast.error(`Please select your ${getFieldLabel('gender', 'gender')}`), false;
      if (isFieldRequired('address') && !personalInfo.address.trim()) return toast.error(`Please enter your ${getFieldLabel('address', 'address')}`), false;
      
      // Validate custom fields
      for (const field of customFields) {
        if (field.is_required && !formData.customFields[field.field_key]) {
          return toast.error(`Please enter a value for ${field.field_name || field.field_label}`), false;
        }
      }
      return true;
    }

    if (step === 2) {
      const isNonNapps = autoGeneratePsn && membershipCategory === 'non_napps_member';
      if (!isNonNapps && isFieldRequired('facilityName') && !professionalInfo.facilityName.trim()) return toast.error(`Please enter your ${getFieldLabel('facilityName', 'school name')}`), false;
      if (isFieldRequired('position') && !professionalInfo.position.trim()) return toast.error(`Please enter your ${isNonNapps ? 'occupation / role' : getFieldLabel('position', 'position/title')}`), false;
      if (isFieldRequired('yearsOfExperience') && !professionalInfo.yearsOfExperience) return toast.error(`Please select your ${getFieldLabel('yearsOfExperience', 'years of experience')}`), false;
      if (isFieldRequired('monthlyIncome') && !professionalInfo.monthlyIncome) return toast.error(`Please select your ${getFieldLabel('monthlyIncome', 'monthly income range')}`), false;
      if (!isNonNapps && isFieldRequired('facilityAddress') && !professionalInfo.facilityAddress.trim()) return toast.error(`Please enter your ${getFieldLabel('facilityAddress', 'school address')}`), false;
      return true;
    }

    if (step === 3) {
      if (isFieldVisible('initialSavings') && isFieldRequired('initialSavings')) {
        const savings = parseFloat(cooperativeInfo.initialSavings) || 0;
        const investment = parseFloat(cooperativeInfo.initialInvestment) || 0;
        const totalContribution = savings + investment;
        if (totalContribution < 5000) {
          toast.error('Combined savings and investment must be at least ₦5,000');
          return false;
        }
      }
      if (requiresRegFeeProof && !regReceiptFile) {
        toast.error(`Mandatory Requirement: Please upload your ${currencySymbol}${registrationFeeAmount.toLocaleString()} registration fee payment receipt before proceeding.`);
        return false;
      }
      return true;
    }

    return true;
  };

  const handleInputChange = (section: string, field: string, value: string) => {
    if (section === 'customFields') {
      setFormData(prev => ({
        ...prev,
        customFields: {
          ...prev.customFields,
          [field]: value
        }
      }));
      return;
    }

    setFormData(prev => ({
      ...prev,
      [section]: {
        ...prev[section as keyof typeof prev],
        [field]: section === 'personalInfo' && field === 'psn' ? normalizePsn(value) : value
      }
    }));
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    console.log('Form submission started...');
    setIsSubmitting(true);

    try {
      const { personalInfo, professionalInfo, cooperativeInfo } = formData;
      for (const step of [1, 2, 3]) {
        if (!validateCurrentStep(step)) return;
      }

      // Calculate total contribution
      const savings = parseFloat(cooperativeInfo.initialSavings) || 0;
      const investment = parseFloat(cooperativeInfo.initialInvestment) || 0;
      const totalContribution = savings + investment;

      if (totalContribution < 5000) {
        toast.error('Combined savings and investment must be at least ₦5,000');
        return;
      }

      // Prepare data for backend API
      const applicationData = {
        name: `${personalInfo.firstName} ${personalInfo.lastName}`,
        psn: autoGeneratePsn ? undefined : normalizePsn(personalInfo.psn),
        email: personalInfo.email.trim(),
        phone: personalInfo.phone.trim(),
        facility_name: professionalInfo.facilityName,
        membership_category: membershipCategory,
        next_of_kin_name: `${personalInfo.firstName} ${personalInfo.lastName}`,
        next_of_kin_phone: personalInfo.phone.trim(),
        savings: savings,
        investment: investment,
        target_saving: parseFloat(cooperativeInfo.targetSavings) || 0,
        target_period: 12,
        metadata: {
          ...formData.customFields,
          membership_category: membershipCategory
        }
      };

      console.log('Submitting application data:', applicationData);

      try {
        await api.post('/applications/check-duplicate', {
          ...(applicationData.psn ? { psn: applicationData.psn } : {}),
          email: applicationData.email
        });
      } catch (error: any) {
        if (error?.response?.status === 409) {
          const message =
            error.response?.data?.message ||
            'Duplicate application detected. You already submitted a membership application recently.';
          toast.error(message);
          return;
        }
        throw error;
      }

      if (requiresRegFeeProof && !regReceiptFile) {
        toast.error(`Mandatory Requirement: Please upload your ${currencySymbol}${registrationFeeAmount.toLocaleString()} registration fee payment receipt to submit your registration.`);
        return;
      }

      // Make API call to backend (multipart/form-data when receipt file is attached)
      let response;
      if (regReceiptFile) {
        const fd = new FormData();
        fd.append('name', applicationData.name);
        if (applicationData.psn) fd.append('psn', applicationData.psn);
        fd.append('email', applicationData.email);
        fd.append('phone', applicationData.phone);
        fd.append('facility_name', applicationData.facility_name);
        fd.append('membership_category', applicationData.membership_category);
        fd.append('next_of_kin_name', applicationData.next_of_kin_name);
        fd.append('next_of_kin_phone', applicationData.next_of_kin_phone);
        fd.append('savings', String(applicationData.savings));
        fd.append('investment', String(applicationData.investment));
        fd.append('target_saving', String(applicationData.target_saving));
        fd.append('target_period', String(applicationData.target_period));
        fd.append('metadata', JSON.stringify(applicationData.metadata));
        fd.append('registration_receipt', regReceiptFile);
        response = await api.post('/applications/apply', fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      } else {
        response = await api.post('/applications/apply', applicationData);
      }

      console.log('API Response:', response.data);

      const applicationId = response.data?.application?.id || response.data?.application_id;
      const submittedPsn = response.data?.application?.psn || applicationData.psn || '';
      setSubmittedResult({
        id: applicationId,
        psn: submittedPsn,
        category: membershipCategory
      });

      // Show success message
      const idLabelText = tenantSlug === 'napps-mcs' ? 'NAPPS MCS Identification Number' : 'Membership No / PSN';
      toast.success(
        `Application submitted successfully! ${idLabelText}: ${submittedPsn}. Redirecting to login...`,
        { duration: 6000 }
      );

      // Reset form
      setFormData({
        personalInfo: {
          psn: '',
          firstName: '',
          lastName: '',
          email: '',
          phone: '',
          dateOfBirth: '',
          gender: '',
          maritalStatus: '',
          address: '',
          city: '',
          state: 'Gombe',
          nationality: 'Nigerian'
        },
        professionalInfo: {
          facilityName: '',
          facilityAddress: '',
          position: '',
          yearsOfExperience: '',
          monthlyIncome: '',
          employmentType: ''
        },
        cooperativeInfo: {
          referredBy: '',
          initialSavings: '',
          initialInvestment: '',
          targetSavings: '',
          reasonForJoining: ''
        },
        customFields: Object.keys(formData.customFields).reduce((acc, key) => ({...acc, [key]: ''}), {})
      });

      // Reset to first step and redirect back to login
      setCurrentStep(1);
      const loginPath = tenantSlug && tenantSlug !== 'default'
        ? `/login?tenant=${encodeURIComponent(tenantSlug)}`
        : '/login';
      navigate(loginPath, {
        replace: true,
        state: {
          registrationSuccess: true,
          psn: submittedPsn,
          applicationId
        }
      });

    } catch (error: any) {
      console.error('Submission error:', error);
      console.error('Error response:', error.response);
      console.error('Error status:', error.response?.status);
      console.error('Error data:', error.response?.data);

      let message = 'Failed to submit application. Please try again.';

      if (error.response?.status === 409) {
        // Handle duplicate member error specifically
        message = error.response.data?.message || 'A member with this PSN or email already exists. Please use different contact information.';
      } else if (error.response?.status === 400) {
        // Handle validation errors
        message = error.response.data?.message || 'Please check your information and try again.';
      } else if (error.response?.data?.message) {
        // Use backend error message if available
        message = error.response.data.message;
      } else if (error.response?.data?.detail) {
        // Some APIs return error details
        message = error.response.data.detail;
      } else if (error.message) {
        // Network or other errors
        message = `Network error: ${error.message}`;
      }

      toast.error(message, { duration: 6000 });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderPersonalInfo = () => (
    <div className="space-y-6">
      <div className="flex items-center mb-4">
        <User className="w-5 h-5 text-primary-500 mr-2" />
        <h3 className="text-lg font-semibold text-gray-900">Personal Information</h3>
      </div>
      
      {autoGeneratePsn && (
        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-3">
          <div className="text-sm font-bold text-gray-900">
            {allowNonNappsRegistration ? 'Select Registration Category *' : 'Registration Category'}
          </div>
          <div className={`grid grid-cols-1 ${allowNonNappsRegistration ? 'sm:grid-cols-2' : ''} gap-3`}>
            <button
              type="button"
              onClick={() => setMembershipCategory('napps_member')}
              className={`p-3.5 rounded-xl border-2 text-left transition-all ${
                membershipCategory === 'napps_member'
                  ? 'border-emerald-700 bg-white shadow-sm ring-2 ring-emerald-600/20'
                  : 'border-gray-200 bg-white/70 hover:border-emerald-300'
              }`}
            >
              <div className="font-bold text-sm text-gray-900">Register as NAPPS Member</div>
              <div className="text-xs text-gray-600 mt-1">
                Private school proprietor / NAPPS member. Assigns ID format: <span className="font-mono font-semibold text-emerald-700">NAPPS-MCS-0001</span>
              </div>
            </button>

            {allowNonNappsRegistration && (
              <button
                type="button"
                onClick={() => setMembershipCategory('non_napps_member')}
                className={`p-3.5 rounded-xl border-2 text-left transition-all ${
                  membershipCategory === 'non_napps_member'
                    ? 'border-emerald-700 bg-white shadow-sm ring-2 ring-emerald-600/20'
                    : 'border-gray-200 bg-white/70 hover:border-emerald-300'
                }`}
              >
                <div className="font-bold text-sm text-gray-900">Register as Non-NAPPS Member</div>
                <div className="text-xs text-gray-600 mt-1">
                  Other eligible applicant (Bye-Law Art. 8.2). Assigns ID format: <span className="font-mono font-semibold text-emerald-700">MCS-0001</span>
                </div>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {!autoGeneratePsn && isFieldVisible('psn') && (
          <div>
            <label htmlFor="membership-psn" className="block text-sm font-medium text-gray-700 mb-1">
              {getFieldLabel('psn', 'PSN (Personal Subhead Number)')} {isFieldRequired('psn') ? '*' : ''}
            </label>
            <input
              id="membership-psn"
              type="text"
              required={isFieldRequired('psn')}
              value={formData.personalInfo.psn}
              onChange={(e) => handleInputChange('personalInfo', 'psn', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder={`Enter your ${getFieldLabel('psn', 'PSN')}`}
            />
            <p className="text-xs text-gray-500 mt-1">5-20 characters (letters and numbers only).</p>
          </div>
        )}
        <div>
          <label htmlFor="membership-first-name" className="block text-sm font-medium text-gray-700 mb-1">First Name *</label>
          <input
            id="membership-first-name"
            type="text"
            required
            value={formData.personalInfo.firstName}
            onChange={(e) => handleInputChange('personalInfo', 'firstName', e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
        </div>
        <div>
          <label htmlFor="membership-last-name" className="block text-sm font-medium text-gray-700 mb-1">Last Name *</label>
          <input
            id="membership-last-name"
            type="text"
            required
            value={formData.personalInfo.lastName}
            onChange={(e) => handleInputChange('personalInfo', 'lastName', e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
        </div>
        <div>
          <label htmlFor="membership-email" className="block text-sm font-medium text-gray-700 mb-1">Email Address *</label>
          <input
            id="membership-email"
            type="email"
            required
            value={formData.personalInfo.email}
            onChange={(e) => handleInputChange('personalInfo', 'email', e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
        </div>
        <div>
          <label htmlFor="membership-phone" className="block text-sm font-medium text-gray-700 mb-1">Phone Number *</label>
          <input
            id="membership-phone"
            type="tel"
            required
            value={formData.personalInfo.phone}
            onChange={(e) => handleInputChange('personalInfo', 'phone', e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
        </div>
        {isFieldVisible('dateOfBirth') && (
          <div>
            <label htmlFor="membership-dob" className="block text-sm font-medium text-gray-700 mb-1">
              {getFieldLabel('dateOfBirth', 'Date of Birth')} {isFieldRequired('dateOfBirth') ? '*' : ''}
            </label>
            <input
              id="membership-dob"
              type="date"
              required={isFieldRequired('dateOfBirth')}
              value={formData.personalInfo.dateOfBirth}
              onChange={(e) => handleInputChange('personalInfo', 'dateOfBirth', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
        )}
        {isFieldVisible('gender') && (
          <div>
            <label htmlFor="membership-gender" className="block text-sm font-medium text-gray-700 mb-1">
              {getFieldLabel('gender', 'Gender')} {isFieldRequired('gender') ? '*' : ''}
            </label>
            <select
              id="membership-gender"
              required={isFieldRequired('gender')}
              value={formData.personalInfo.gender}
              onChange={(e) => handleInputChange('personalInfo', 'gender', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            >
              <option value="">Select Gender</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
        )}
      </div>
      
      {isFieldVisible('address') && (
        <div>
          <label htmlFor="membership-address" className="block text-sm font-medium text-gray-700 mb-1">
            {getFieldLabel('address', 'Address')} {isFieldRequired('address') ? '*' : ''}
          </label>
          <textarea
            id="membership-address"
            required={isFieldRequired('address')}
            rows={3}
            value={formData.personalInfo.address}
            onChange={(e) => handleInputChange('personalInfo', 'address', e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
        </div>
      )}

      {/* Render Dynamic Custom Fields */}
      {customFields.length > 0 && (
        <div className="pt-6 border-t border-gray-200 mt-6">
          <h4 className="text-md font-medium text-gray-900 mb-4">Additional Information</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {customFields.map((field) => (
              <div key={field.id}>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {field.field_label} {field.is_required && '*'}
                </label>
                {field.field_type === 'text' && (
                  <input
                    type="text"
                    required={field.is_required}
                    value={formData.customFields[field.field_key] || ''}
                    onChange={(e) => handleInputChange('customFields', field.field_key, e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                )}
                {field.field_type === 'number' && (
                  <input
                    type="number"
                    required={field.is_required}
                    value={formData.customFields[field.field_key] || ''}
                    onChange={(e) => handleInputChange('customFields', field.field_key, e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                )}
                {field.field_type === 'date' && (
                  <input
                    type="date"
                    required={field.is_required}
                    value={formData.customFields[field.field_key] || ''}
                    onChange={(e) => handleInputChange('customFields', field.field_key, e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                )}
                {field.field_type === 'boolean' && (
                  <select
                    required={field.is_required}
                    value={formData.customFields[field.field_key] || ''}
                    onChange={(e) => handleInputChange('customFields', field.field_key, e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  >
                    <option value="">Select</option>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderProfessionalInfo = () => {
    const isNonNapps = autoGeneratePsn && membershipCategory === 'non_napps_member';
    return (
    <div className="space-y-6">
      <div className="flex items-center mb-4">
        <Briefcase className="w-5 h-5 text-primary-500 mr-2" />
        <h3 className="text-lg font-semibold text-gray-900">
          {isNonNapps ? 'Occupation & Income Information' : 'School & Professional Information'}
        </h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {!isNonNapps && isFieldVisible('facilityName') && (
          <div>
            <label htmlFor="membership-facility-name" className="block text-sm font-medium text-gray-700 mb-1">
              {getFieldLabel('facilityName', 'School Name')} {isFieldRequired('facilityName') ? '*' : ''}
            </label>
            <input
              id="membership-facility-name"
              type="text"
              required={isFieldRequired('facilityName')}
              value={formData.professionalInfo.facilityName}
              onChange={(e) => handleInputChange('professionalInfo', 'facilityName', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
        )}
        {isFieldVisible('position') && (
          <div>
            <label htmlFor="membership-position" className="block text-sm font-medium text-gray-700 mb-1">
              {isNonNapps ? 'Occupation / Role' : getFieldLabel('position', 'Position/Title')} {isFieldRequired('position') ? '*' : ''}
            </label>
            <input
              id="membership-position"
              type="text"
              required={isFieldRequired('position')}
              value={formData.professionalInfo.position}
              onChange={(e) => handleInputChange('professionalInfo', 'position', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
        )}
        {isFieldVisible('yearsOfExperience') && (
          <div>
            <label htmlFor="membership-years-exp" className="block text-sm font-medium text-gray-700 mb-1">
              {getFieldLabel('yearsOfExperience', 'Years of Experience')} {isFieldRequired('yearsOfExperience') ? '*' : ''}
            </label>
            <select
              id="membership-years-exp"
              required={isFieldRequired('yearsOfExperience')}
              value={formData.professionalInfo.yearsOfExperience}
              onChange={(e) => handleInputChange('professionalInfo', 'yearsOfExperience', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            >
              <option value="">Select Experience</option>
              <option value="0-2">0-2 years</option>
              <option value="3-5">3-5 years</option>
              <option value="6-10">6-10 years</option>
              <option value="10+">10+ years</option>
            </select>
          </div>
        )}
        {isFieldVisible('monthlyIncome') && (
          <div>
            <label htmlFor="membership-monthly-income" className="block text-sm font-medium text-gray-700 mb-1">
              {getFieldLabel('monthlyIncome', 'Monthly Income Range')} {isFieldRequired('monthlyIncome') ? '*' : ''}
            </label>
            <select
              id="membership-monthly-income"
              required={isFieldRequired('monthlyIncome')}
              value={formData.professionalInfo.monthlyIncome}
              onChange={(e) => handleInputChange('professionalInfo', 'monthlyIncome', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            >
              <option value="">Select Income Range</option>
              <option value="50000-100000">₦50,000 - ₦100,000</option>
              <option value="100000-200000">₦100,000 - ₦200,000</option>
              <option value="200000-500000">₦200,000 - ₦500,000</option>
              <option value="500000+">₦500,000+</option>
            </select>
          </div>
        )}
      </div>

      {!isNonNapps && isFieldVisible('facilityAddress') && (
        <div>
          <label htmlFor="membership-facility-address" className="block text-sm font-medium text-gray-700 mb-1">
            {getFieldLabel('facilityAddress', 'School Address')} {isFieldRequired('facilityAddress') ? '*' : ''}
          </label>
          <textarea
            id="membership-facility-address"
            required={isFieldRequired('facilityAddress')}
            rows={3}
            value={formData.professionalInfo.facilityAddress}
            onChange={(e) => handleInputChange('professionalInfo', 'facilityAddress', e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
        </div>
      )}
    </div>
    );
  };

  const renderCooperativeInfo = () => (
    <div className="space-y-6">
      <div className="flex items-center mb-4">
        <FileText className="w-5 h-5 text-primary-500 mr-2" />
        <h3 className="text-lg font-semibold text-gray-900">Cooperative Information</h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {isFieldVisible('initialSavings') && (
          <div>
            <label htmlFor="membership-initial-savings" className="block text-sm font-medium text-gray-700 mb-1">
              {getFieldLabel('initialSavings', 'Initial Savings (₦)')} {isFieldRequired('initialSavings') ? '*' : ''}
            </label>
            <input
              id="membership-initial-savings"
              type="number"
              required={isFieldRequired('initialSavings')}
              min="0"
              value={formData.cooperativeInfo.initialSavings}
              onChange={(e) => handleInputChange('cooperativeInfo', 'initialSavings', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="0"
            />
          </div>
        )}
        {isFieldVisible('initialInvestment') && (
          <div>
            <label htmlFor="membership-initial-investment" className="block text-sm font-medium text-gray-700 mb-1">
              {getFieldLabel('initialInvestment', 'Initial Investment/Shares (₦)')} {isFieldRequired('initialInvestment', false) ? '*' : ''}
            </label>
            <input
              id="membership-initial-investment"
              type="number"
              required={isFieldRequired('initialInvestment', false)}
              min="0"
              value={formData.cooperativeInfo.initialInvestment}
              onChange={(e) => handleInputChange('cooperativeInfo', 'initialInvestment', e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="0"
            />
          </div>
        )}
      </div>

      {(() => {
        const initSav = parseFloat(formData.cooperativeInfo.initialSavings) || 0;
        const initInv = parseFloat(formData.cooperativeInfo.initialInvestment) || 0;
        const grossInitial = initSav + initInv;
        const firstDeduction = grossInitial > 0 ? registrationFee : 0;
        const netCredited = Math.max(0, grossInitial - firstDeduction);
        const isBelowFee = grossInitial > 0 && registrationFee > 0 && grossInitial <= registrationFee;

        return (
          <div
            className={`px-3.5 py-2.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-x-4 gap-y-1 ${
              isBelowFee ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Gross: <strong>{currencySymbol}{grossInitial.toLocaleString()}</strong>
              </span>
              {registrationFee > 0 && (
                <>
                  <span className="text-gray-400">−</span>
                  <span className="text-red-700">
                    Reg. Fee: <strong>{currencySymbol}{registrationFee.toLocaleString()}</strong>
                  </span>
                </>
              )}
              <span className="text-gray-400">=</span>
              <span className="text-emerald-800 font-bold text-sm">
                Net Credited: {currencySymbol}{netCredited.toLocaleString()}
              </span>
            </div>
            {isBelowFee ? (
              <span className="font-semibold text-amber-800">
                Must exceed {currencySymbol}{registrationFee.toLocaleString()} fee
              </span>
            ) : monthlyAdminFee > 0 ? (
              <span className="text-[11px] text-gray-600">
                Monthly Admin Fee: {currencySymbol}{monthlyAdminFee.toLocaleString()}/mo
              </span>
            ) : null}
          </div>
        );
      })()}

      <div>
        <label htmlFor="membership-target-savings" className="block text-sm font-medium text-gray-700 mb-1">Target Monthly Savings ({currencySymbol}) - Optional</label>
        <input
          id="membership-target-savings"
          type="number"
          min="0"
          value={formData.cooperativeInfo.targetSavings}
          onChange={(e) => handleInputChange('cooperativeInfo', 'targetSavings', e.target.value)}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          placeholder="0"
        />
      </div>

      <div>
        <label htmlFor="membership-reason" className="block text-sm font-medium text-gray-700 mb-1">Reason for Joining</label>
        <textarea
          id="membership-reason"
          rows={3}
          value={formData.cooperativeInfo.reasonForJoining}
          onChange={(e) => handleInputChange('cooperativeInfo', 'reasonForJoining', e.target.value)}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          placeholder={`Tell us why you want to join ${tenant?.name || 'the Cooperative'}...`}
        />
      </div>

      {/* Mandatory Registration Fee Payment Proof Upload (NAPPS-MCS) */}
      {requiresRegFeeProof && (
        <div className="p-5 rounded-xl bg-amber-50 border-2 border-amber-400 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold text-amber-950">
                Mandatory Requirement: {currencySymbol}{registrationFeeAmount.toLocaleString()} Registration Fee Payment Proof *
              </h4>
              <p className="text-sm text-amber-900 mt-1 leading-relaxed">
                Mandatory Requirement: Please pay the {currencySymbol}{registrationFeeAmount.toLocaleString()} registration fee into the cooperative&apos;s bank account and upload your proof/receipt of payment below. You cannot proceed with or submit your registration without uploading this receipt.
              </p>
            </div>
          </div>

          {bankNotice && (bankNotice.bank_name || bankNotice.account_number) && (
            <div className="p-3.5 rounded-lg bg-white border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2 text-emerald-900 font-semibold">
                <Landmark className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Designated Cooperative Bank Account</span>
              </div>
              <div className="text-xs sm:text-sm text-gray-800 space-y-0.5 sm:text-right">
                <div><strong>Bank:</strong> {bankNotice.bank_name || '—'}</div>
                <div><strong>Account Number:</strong> <span className="font-mono font-bold text-emerald-800">{bankNotice.account_number || '—'}</span></div>
                <div><strong>Account Name:</strong> {bankNotice.account_name || '—'}</div>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="registration-fee-receipt" className="block text-sm font-semibold text-gray-900 mb-2">
              Upload Registration Fee Receipt (JPG, PNG, or PDF — Max 5MB) *
            </label>
            {!regReceiptFile ? (
              <label
                htmlFor="registration-fee-receipt"
                className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-amber-400 rounded-xl cursor-pointer bg-white hover:bg-amber-50/50 transition"
              >
                <Upload className="w-7 h-7 text-amber-700 mb-1.5" />
                <span className="text-sm font-semibold text-gray-800">Click to select your payment receipt</span>
                <span className="text-xs text-gray-500 mt-0.5">Supports JPG, PNG, PDF (max 5MB)</span>
                <input
                  id="registration-fee-receipt"
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                  onChange={handleRegReceiptChange}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {regReceiptPreview ? (
                    <img src={regReceiptPreview} alt="Receipt preview" className="w-12 h-12 rounded object-cover border border-emerald-200 shrink-0" />
                  ) : (
                    <FileText className="w-10 h-10 text-emerald-700 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-emerald-950 truncate">{regReceiptFile.name}</div>
                    <div className="text-xs text-emerald-700">{(regReceiptFile.size / 1024).toFixed(1)} KB — Ready for admin verification</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRegReceiptFile(null);
                    setRegReceiptPreview(null);
                  }}
                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100"
                  title="Remove receipt"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const renderReview = () => (
    <div className="space-y-6">
      <div className="flex items-center mb-4">
        <CheckCircle className="w-5 h-5 text-primary-500 mr-2" />
        <h3 className="text-lg font-semibold text-gray-900">Review Your Application</h3>
      </div>

      <div className="bg-gray-50 p-6 rounded-lg space-y-4">
        <div>
          <h4 className="font-medium text-gray-900 mb-2">Personal Information</h4>
          <p className="text-sm text-gray-600">
            <strong>Name:</strong> {formData.personalInfo.firstName} {formData.personalInfo.lastName}<br/>
            {!autoGeneratePsn && <><strong>PSN:</strong> {formData.personalInfo.psn}<br/></>}
            {autoGeneratePsn && <><strong>Category:</strong> {membershipCategory === 'non_napps_member' ? 'Non-NAPPS Member' : 'NAPPS Member'}<br/></>}
            <strong>Email:</strong> {formData.personalInfo.email}<br/>
            <strong>Phone:</strong> {formData.personalInfo.phone}<br/>
            <strong>Address:</strong> {formData.personalInfo.address}
          </p>
        </div>

        <div>
          <h4 className="font-medium text-gray-900 mb-2">
            {autoGeneratePsn && membershipCategory === 'non_napps_member' ? 'Occupation & Income Information' : 'Professional Information'}
          </h4>
          <p className="text-sm text-gray-600">
            {!(autoGeneratePsn && membershipCategory === 'non_napps_member') && isFieldVisible('facilityName') && (
              <><strong>{getFieldLabel('facilityName', 'School Name')}:</strong> {formData.professionalInfo.facilityName}<br/></>
            )}
            {isFieldVisible('position') && (
              <><strong>{autoGeneratePsn && membershipCategory === 'non_napps_member' ? 'Occupation / Role' : getFieldLabel('position', 'Position')}:</strong> {formData.professionalInfo.position}<br/></>
            )}
            {isFieldVisible('yearsOfExperience') && (<><strong>{getFieldLabel('yearsOfExperience', 'Experience')}:</strong> {formData.professionalInfo.yearsOfExperience}<br/></>)}
            {isFieldVisible('monthlyIncome') && (<><strong>{getFieldLabel('monthlyIncome', 'Income')}:</strong> {formData.professionalInfo.monthlyIncome}</>)}
          </p>
        </div>

        {(() => {
          const initSav = parseFloat(formData.cooperativeInfo.initialSavings) || 0;
          const initInv = parseFloat(formData.cooperativeInfo.initialInvestment) || 0;
          const grossInitial = initSav + initInv;
          const netCredited = Math.max(0, grossInitial - (grossInitial > 0 ? registrationFee : 0));
          return (
            <div>
              <h4 className="font-medium text-gray-900 mb-2">Cooperative Information &amp; Fee Breakdown</h4>
              <p className="text-sm text-gray-600">
                <strong>Initial Savings:</strong> {currencySymbol}{initSav.toLocaleString()}<br/>
                <strong>Initial Investment:</strong> {currencySymbol}{initInv.toLocaleString()}<br/>
                <strong>Total Gross Contribution:</strong> {currencySymbol}{grossInitial.toLocaleString()}<br/>
                {registrationFee > 0 && (
                  <>
                    <strong className="text-red-700">Registration Fee Deducted:</strong>{' '}
                    <span className="text-red-700">- {currencySymbol}{registrationFee.toLocaleString()}</span><br/>
                  </>
                )}
                <strong className="text-emerald-800">Net Credited to Account:</strong>{' '}
                <span className="text-emerald-800 font-bold">{currencySymbol}{netCredited.toLocaleString()}</span><br/>
                <strong>Target Savings:</strong> {currencySymbol}{(parseFloat(formData.cooperativeInfo.targetSavings) || 0).toLocaleString()}
              </p>
            </div>
          );
        })()}
      </div>

      <div className="bg-primary-50 p-4 rounded-lg">
        <p className="text-sm text-primary-800">
          <strong>Schedule XI — Members&apos; Declaration:</strong> I voluntarily apply for membership of{' '}
          {tenant?.name || 'the Cooperative'} and agree to abide by its Constitution, Bye-Laws, policies and lawful decisions. I undertake to pay my approved obligations, repay loans when due, protect Society property and conduct myself honestly.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {submittedResult && (
          <div className="mb-6 p-5 rounded-xl bg-emerald-50 border-2 border-emerald-600 text-emerald-950 space-y-2">
            <div className="font-bold text-lg flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-emerald-700" />
              Application Submitted Successfully
            </div>
            <p className="text-sm">
              Your {tenantSlug === 'napps-mcs' ? 'NAPPS MCS Identification Number' : 'Membership / PSN Number'}:{' '}
              <span className="font-mono font-extrabold bg-white px-2.5 py-1 rounded border border-emerald-300">
                {submittedResult.psn}
              </span>
            </p>
            <p className="text-xs text-emerald-800">
              Please save this number. Once your application is approved, use it to log in and complete your profile.
            </p>
          </div>
        )}
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Join {tenant?.name || 'Cooperative Society'}</h1>
          <p className="text-gray-600">Apply to become a member of {tenant?.name || 'the cooperative'}. Save, invest, and grow together.</p>
        </div>

        {/* Progress Steps */}
        <div className="mb-8">
          <div className="flex items-center justify-center space-x-4">
            {[1, 2, 3, 4].map((step) => (
              <div key={step} className="flex items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  currentStep >= step ? 'bg-primary-500 text-white' : 'bg-gray-200 text-gray-600'
                }`}>
                  {currentStep > step ? <CheckCircle className="w-4 h-4" /> : step}
                </div>
                {step < 4 && (
                  <div className={`w-16 h-1 mx-2 ${
                    currentStep > step ? 'bg-primary-500' : 'bg-gray-200'
                  }`} />
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-center mt-2 space-x-8 text-xs text-gray-600">
            <span>Personal</span>
            <span>Professional</span>
            <span>Cooperative</span>
            <span>Review</span>
          </div>
        </div>

        {/* Form */}
        <div className="bg-white rounded-lg shadow p-6">
          <form onSubmit={handleSubmit}>
            {currentStep === 1 && renderPersonalInfo()}
            {currentStep === 2 && renderProfessionalInfo()}
            {currentStep === 3 && renderCooperativeInfo()}
            {currentStep === 4 && renderReview()}
            
            {/* Navigation Buttons */}
            <div className="flex justify-between mt-8">
              <button
                type="button"
                onClick={() => setCurrentStep(Math.max(1, currentStep - 1))}
                disabled={currentStep === 1}
                className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              
              {currentStep < 4 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!validateCurrentStep(currentStep)) return;
                    setCurrentStep(Math.min(4, currentStep + 1));
                  }}
                  className="px-6 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600"
                >
                  Next
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center min-w-[200px]"
                >
                  {isSubmitting ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                      <span>Submitting Application...</span>
                    </>
                  ) : (
                    'Submit Application'
                  )}
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
