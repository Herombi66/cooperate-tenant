import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTenant } from '../contexts/TenantContext';
import { AdminDashboard } from '../components/Dashboard/AdminDashboard';
import { MemberDashboard } from '../components/Dashboard/MemberDashboard';
import { TreasurerDashboard } from '../components/Dashboard/TreasurerDashboard';
import { ChairmanDashboard } from '../components/Dashboard/ChairmanDashboard';
import { NappsPortalValidationLogsPanel } from '../components/Dashboard/NappsPortalValidationLogsPanel';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { tenant } = useTenant();

  if (!user) return null;

  const isNappsAdmin = user.role !== 'member' && tenant?.id?.toLowerCase() === 'napps-mcs';

  const renderDashboard = () => {
    switch (user.role) {
      case 'member':
        return <MemberDashboard />;
      case 'admin':
      case 'super_admin':
      case 'chairman':
      case 'secretary':
      case 'assistant_secretary':
      case 'treasurer':
      case 'financial_secretary':
      case 'auditor':
      case 'state_auditor':
      case 'pro':
      default:
        return <AdminDashboard />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user.name}
        </h1>
        <div className="text-sm text-gray-500">
          Role: <span className="capitalize font-medium">{user.role?.replace(/_/g, ' ')}</span>
        </div>
      </div>
      {renderDashboard()}
      {isNappsAdmin && <NappsPortalValidationLogsPanel />}
    </div>
  );
};