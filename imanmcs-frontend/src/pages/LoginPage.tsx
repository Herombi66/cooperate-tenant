import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Heart, CheckCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTenant } from '../contexts/TenantContext';
import toast from 'react-hot-toast';
import fmckLogo from '../Assets/logo.png';
import { useTenantTerminology } from '../utils/tenantTerminology';

const loginSchema = z.object({
  psn: z.string().min(1, 'This field is required'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormData = z.infer<typeof loginSchema>;

// Animation variants
const containerVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      staggerChildren: 0.1
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4 }
  }
};

const buttonVariants = {
  hover: {
    scale: 1.02,
    transition: { duration: 0.2 }
  },
  tap: { scale: 0.98 }
};

export const LoginPage: React.FC = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const { tenant } = useTenant();
  const { idLabel, isFmck } = useTenantTerminology();
  const navigate = useNavigate();
  const location = useLocation();
  const regState = (location.state as { registrationSuccess?: boolean; psn?: string; applicationId?: any } | null);

  const urlParams = new URLSearchParams(window.location.search);
  const queryTenant = urlParams.get('tenant');
  const currentTenantId = (queryTenant && queryTenant !== 'default')
    ? queryTenant
    : (tenant?.id && tenant.id !== 'default' ? tenant.id : localStorage.getItem('previewTenantId') || '');
  const isFmcksmcs = currentTenantId.toLowerCase() === 'fmcksmcs' || currentTenantId.toLowerCase() === 'fmck' || (tenant?.name?.toLowerCase().includes('kumo') ?? false) || isFmck;
  const homepageUrl = isFmcksmcs ? '/fmcksmcs' : (currentTenantId && currentTenantId !== 'default' ? `/${currentTenantId}` : '/');

  React.useEffect(() => {
    if (queryTenant && queryTenant !== 'default') {
      localStorage.setItem('previewTenantId', queryTenant);
      localStorage.setItem('tenant_id', queryTenant);
    }
  }, [queryTenant]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      psn: regState?.psn || '',
      password: ''
    }
  });

  const onSubmit = async (data: LoginFormData) => {
    setIsLoading(true);
    try {
      await login(data.psn, data.password);
      toast.success('Login successful!');
      navigate('/dashboard');
    } catch (error) {
      toast.error(`Invalid ${idLabel} or password`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-white flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <motion.div
        className="max-w-md w-full space-y-8"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <motion.div className="text-center" variants={itemVariants}>
          <motion.div
            className="flex justify-center"
            variants={itemVariants}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            {isFmcksmcs ? (
              <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center p-1.5 shadow-md border border-gray-100 ring-2 ring-primary-100">
                <img
                  src={tenant?.theme?.logoUrl || fmckLogo}
                  alt={tenant?.name || 'FMC Kumo Logo'}
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
            ) : tenant?.theme?.logoUrl ? (
              <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center p-1.5 shadow-md border border-gray-100 ring-2 ring-primary-100">
                <img
                  src={tenant.theme.logoUrl}
                  alt={tenant?.name || 'Cooperative Logo'}
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
            ) : (
              <div className="w-16 h-16 bg-primary-500 rounded-full flex items-center justify-center">
                <Heart className="w-8 h-8 text-white" />
              </div>
            )}
          </motion.div>
          <motion.h2
            className="mt-6 text-3xl font-bold text-gray-900"
            variants={itemVariants}
          >
            Welcome Back
          </motion.h2>
          <motion.p
            className="mt-2 text-sm text-gray-600"
            variants={itemVariants}
          >
            Sign in to your {tenant?.name || (isFmcksmcs ? 'FMC Kumo Staff MPCS Ltd' : 'Cooperative')} account
          </motion.p>
        </motion.div>

        {regState?.registrationSuccess && (
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-950 text-sm space-y-1">
            <div className="font-bold flex items-center gap-2 text-emerald-800">
              <CheckCircle className="w-4 h-4 shrink-0" />
              Registration Submitted Successfully
            </div>
            {regState.psn && (
              <p className="text-xs">
                Your {idLabel}:{' '}
                <span className="font-mono font-bold bg-white px-2 py-0.5 rounded border border-emerald-200">
                  {regState.psn}
                </span>
              </p>
            )}
            <p className="text-xs text-emerald-800">
              Once your application is approved by the administrator, use your {idLabel} and credentials sent to your email to sign in.
            </p>
          </div>
        )}

        <motion.div
          className="bg-white py-8 px-6 shadow-lg rounded-lg"
          variants={itemVariants}
        >
          <form className="space-y-6" onSubmit={handleSubmit(onSubmit)}>
            <div>
              <label htmlFor="psn" className="block text-sm font-medium text-gray-700">
                {isFmck ? 'IPPIS Number' : (idLabel !== 'PSN' ? idLabel : 'PSN (Personal Service Number)')}
              </label>
              <input
                {...register('psn')}
                type="text"
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500"
                placeholder={`Enter your ${idLabel}`}
              />
              {errors.psn && (
                <p className="mt-1 text-sm text-red-600">{errors.psn.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                Password
              </label>
              <div className="mt-1 relative">
                <input
                  {...register('password')}
                  type={showPassword ? 'text' : 'password'}
                  className="block w-full px-3 py-2 pr-10 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5 text-gray-400" />
                  ) : (
                    <Eye className="h-5 w-5 text-gray-400" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-sm text-red-600">{errors.password.message}</p>
              )}
            </div>



            <motion.button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-500 hover:bg-primary-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed"
              variants={buttonVariants}
              whileHover="hover"
              whileTap="tap"
            >
              {isLoading ? 'Signing in...' : 'Sign in'}
            </motion.button>
          </form>

          <div className="mt-6 text-center">
            <Link
              to={homepageUrl}
              className="text-sm text-primary-600 hover:text-primary-500 font-medium"
            >
              ← Back to Homepage
            </Link>
          </div>

          <div className="mt-8 pt-4 border-t border-gray-100 dark:border-gray-800 text-center">
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Developed by <span className="font-semibold text-gray-700 dark:text-gray-200">C&S Company</span>
            </p>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
};
