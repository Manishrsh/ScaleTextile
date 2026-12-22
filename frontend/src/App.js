import React from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useOutletContext,
} from 'react-router-dom';
import Login from './pages/Login';
import AuthCallback from './components/AuthCallback';
import ProtectedRoute from './components/ProtectedRoute';
import Dashboard, {
  ComingSoon,
  CompressorMonitoring,
  DashboardOverview,
  HPlantMonitoring,
  LoomMonitoring,
  PowerMonitoring,
  WeaverAnalytics,
} from './pages/Dashboard';
import MachineMasterScreen from './pages/MachineMasterScreen';
import GroupConfigScreen from './pages/GroupConfigScreen';
import LongStopScreen from './pages/LongStopScreen';
import GroupPerformanceScreen from './pages/GroupPerformanceScreen';
import OrdersPage from './pages/OrdersPage';
import TransactionsPage from './pages/TransactionsPage';
import SettingsPage from './pages/SettingsPage';
import WeaverAssignmentScreen from './pages/WeaverAssignmentScreen';
import EmployeeManagementScreen from './pages/EmployeeManagementScreen';
import RolePermissionScreen from './pages/RolePermissionScreen';
import ProductionMonitoringReport from './pages/reports/ProductionMonitoringReport';
import ReportsPage from './pages/ReportsPage';
import WeaverEfficiencyReport from './pages/reports/WeaverEfficiencyReport';
import ShiftProductionReport from './pages/reports/ShiftProductionReport';
import MachinePerformanceReport from './pages/reports/MachinePerformanceReport';
import ProductionAnalyticsScreen from './pages/ProductionAnalyticsScreen';
import './App.css';

function DashboardDataRoute({ component: Component }) {
  const { data, loading } = useOutletContext();
  return <Component data={data} loading={loading} />;
}

function ReportRoute({ component: Component, initialReport, fixedReport = false }) {
  const { data, loading } = useOutletContext();
  return <Component data={data} loading={loading} initialReport={initialReport} fixedReport={fixedReport} />;
}

function SettingsTabRoute({ tab }) {
  return <SettingsPage activeTab={tab} />;
}

function RolePermissionsRoute() {
  const { effectivePermissions } = useOutletContext();
  return (
    <RolePermissionScreen
      canEdit={effectivePermissions.includes('api:roles.update') || effectivePermissions.includes('api:*')}
    />
  );
}

function AppRouter() {
  const location = useLocation();

  // Check for session_id in URL fragment - process BEFORE any route matching
  if (location.hash?.includes('session_id=')) {
    return <AuthCallback />;
  }

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/sign-in" element={<Login />} />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Dashboard />}>
          <Route path="/dashboard" element={<DashboardDataRoute component={DashboardOverview} />} />
          <Route path="/looms" element={<DashboardDataRoute component={LoomMonitoring} />} />
          <Route path="/machine-master" element={<MachineMasterScreen />} />
          <Route path="/machine-group" element={<GroupConfigScreen />} />
          <Route path="/power" element={<DashboardDataRoute component={PowerMonitoring} />} />
          <Route path="/long-stops" element={<LongStopScreen />} />
          <Route path="/hplant" element={<DashboardDataRoute component={HPlantMonitoring} />} />
          <Route path="/compressors" element={<DashboardDataRoute component={CompressorMonitoring} />} />

          <Route path="/analytics" element={<ProductionAnalyticsScreen />} />
          <Route path="/analytics/production" element={<ProductionAnalyticsScreen />} />
          <Route path="/analytics/long-stops" element={<LongStopScreen />} />
          <Route path="/analytics/group-performance" element={<GroupPerformanceScreen />} />
          <Route path="/analytics/weaver" element={<WeaverAnalytics />} />

          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/transactions" element={<EmployeeManagementScreen />} />
          <Route path="/transactions/employees" element={<EmployeeManagementScreen />} />
          <Route path="/transactions/weaver-assignment" element={<WeaverAssignmentScreen />} />
          <Route path="/transactions/attendance" element={<TransactionsPage />} />

          <Route path="/reports" element={<ReportRoute component={ReportsPage} initialReport="article-production" />} />
          <Route path="/reports/article-production" element={<ReportRoute component={ReportsPage} initialReport="article-production" fixedReport />} />
          <Route path="/reports/daily-production" element={<ReportRoute component={ReportsPage} initialReport="daily" fixedReport />} />
          <Route path="/reports/weekly-production" element={<ReportRoute component={ReportsPage} initialReport="weekly" fixedReport />} />
          <Route path="/reports/monthly-production" element={<ReportRoute component={ReportsPage} initialReport="monthly" fixedReport />} />
          <Route path="/reports/production" element={<ReportRoute component={ProductionMonitoringReport} />} />
          <Route path="/reports/weaver-efficiency" element={<ReportRoute component={WeaverEfficiencyReport} />} />
          <Route path="/reports/shift-production" element={<ReportRoute component={ShiftProductionReport} />} />
          <Route path="/reports/machine-performance" element={<ReportRoute component={MachinePerformanceReport} />} />

          <Route path="/settings" element={<ComingSoon title="Settings" />} />
          <Route path="/settings/shifts" element={<SettingsTabRoute tab="shifts" />} />
          <Route path="/settings/thresholds" element={<SettingsTabRoute tab="thresholds" />} />
          <Route path="/settings/users" element={<SettingsTabRoute tab="users" />} />
          <Route path="/settings/roles" element={<SettingsTabRoute tab="roles" />} />
          <Route path="/settings/role-permissions" element={<RolePermissionsRoute />} />
          <Route path="/settings/whatsapp" element={<SettingsTabRoute tab="whatsapp" />} />

          <Route path="*" element={<ComingSoon title="Page" />} />
        </Route>
      </Route>
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppRouter />
    </BrowserRouter>
  );
}

export default App;
