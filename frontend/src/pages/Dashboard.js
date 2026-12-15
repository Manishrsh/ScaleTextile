import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { buildMenuTree, getCurrentMenuName, getCurrentMenuRecord } from '../lib/navigation';
import {
  House, Factory, Lightning, Drop, Wind, ChartBar,
  Package, Users, FileText, Gear, SignOut, Bell,
  Target, Warning, AcornIcon, CaretDown, CaretRight, Cpu, Stack,
  Table, SquaresFour, TextT, Clock, ShieldCheck
} from '@phosphor-icons/react';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts/core';
import { LineChart, BarChart, PieChart, GaugeChart } from 'echarts/charts';
import {
  GridComponent,
  TooltipComponent,
  TitleComponent,
  LegendComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import OrdersPage from './OrdersPage';
import TransactionsPage from './TransactionsPage';
import ReportsPage from './ReportsPage';
import SettingsPage from './SettingsPage';
import LongStopScreen from './LongStopScreen';
import GroupPerformanceScreen from './GroupPerformanceScreen';
import LongStopMonitoring from './LongStopScreen';
import WeaverAssignmentScreen from './WeaverAssignmentScreen';
import EmployeeManagementScreen from './EmployeeManagementScreen';
import RolePermissionScreen from './RolePermissionScreen';
import MachineMasterScreen from './MachineMasterScreen';
import GroupConfigScreen from './GroupConfigScreen';
import ProductionMonitoringReport from './reports/ProductionMonitoringReport';
import WeaverEfficiencyReport from './reports/WeaverEfficiencyReport';
import ShiftProductionReport from './reports/ShiftProductionReport';
import MachinePerformanceReport from './reports/MachinePerformanceReport';


echarts.use([
  LineChart,
  BarChart,
  PieChart,
  GaugeChart,
  GridComponent,
  TooltipComponent,
  TitleComponent,
  LegendComponent,
  CanvasRenderer
]);

const API_URL = process.env.REACT_APP_BACKEND_URL || '';
const ICONS = {
  House, Factory, Lightning, Drop, Wind, ChartBar, Package, Users, FileText, Gear,
  Target, Warning, CaretDown, CaretRight, Cpu, Stack, Table, SquaresFour, TextT,
  Clock, Bell, ShieldCheck,
};

function Dashboard({ user: initialUser }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(initialUser);
  const [menuRecords, setMenuRecords] = useState([]);
  const [effectivePermissions, setEffectivePermissions] = useState([]);
  const currentMenuRecord = getCurrentMenuRecord(menuRecords, location.pathname);
  const activeParentId = currentMenuRecord?.parent_id;
  const activeMenu = currentMenuRecord?.name || getCurrentMenuName(menuRecords, location.pathname);
  const [expandedMenus, setExpandedMenus] = useState([]);
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [requestVersion, setRequestVersion] = useState(0);
  const forceRefreshMenu = React.useRef(null);
  const responseCache = React.useRef(new Map());
  const menuItems = buildMenuTree(menuRecords, ICONS, SquaresFour);

  useEffect(() => {
    if (user) return undefined;

    const controller = new AbortController();
    axios.get(`${API_URL}/api/auth/me`, {
      withCredentials: true,
      signal: controller.signal,
    })
      .then(({ data: userData }) => setUser(userData))
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error('Failed to fetch user:', error);
        navigate('/login');
      });

    return () => controller.abort();
  }, [user, navigate]);

  useEffect(() => {
    if (!user) return undefined;

    let endpoint = '';
    switch (activeMenu) {
      case 'Dashboard':
        endpoint = '/api/dashboard/overview';
        break;
      case 'Loom Monitoring':
        endpoint = '/api/looms';
        break;
      case 'Power Monitoring':
        endpoint = '/api/power/factory-total?hours=24';
        break;
      case 'H-Plant Monitoring':
        endpoint = '/api/hplant/trends?hours=24';
        break;
      case 'Compressor Monitoring':
        endpoint = '/api/compressors';
        break;
      case 'Analytics':
        endpoint = '/api/analytics/production?days=7';
        break;
      default:
        setLoading(false);
        setLoadError(false);
        setData({});
        return undefined;
    }

    const cacheKey = `${user.id || user.user_id || user.email}:${endpoint}`;
    const cached = responseCache.current.get(cacheKey);
    if (cached) setData(cached.data);
    else setData({});
    const forceRefresh = requestVersion > 0 && forceRefreshMenu.current === activeMenu;
    if (forceRefresh) forceRefreshMenu.current = null;
    if (cached && cached.expiresAt > Date.now() && !forceRefresh) {
      setLoading(false);
      setLoadError(false);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    axios.get(`${API_URL}${endpoint}`, {
      withCredentials: true,
      signal: controller.signal,
    })
      .then(({ data: responseData }) => {
        responseCache.current.set(cacheKey, {
          data: responseData,
          expiresAt: Date.now() + 15_000,
        });
        setData(responseData);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          console.error('Failed to fetch data:', error);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [activeMenu, requestVersion, user]);

  useEffect(() => {
    let isCurrent = true;
    if (!user) return undefined;
    axios.get(`${API_URL}/api/settings/navigation`, { withCredentials: true })
      .then(({ data: response }) => {
        if (isCurrent) {
          setMenuRecords(Array.isArray(response.menus) ? response.menus : []);
          setEffectivePermissions(Array.isArray(response.permissionCodes) ? response.permissionCodes : []);
        }
      })
      .catch((error) => {
        console.error('Failed to load navigation:', error);
        if (isCurrent) setMenuRecords([]);
      });
    return () => { isCurrent = false; };
  }, [user]);

  const handleLogout = async () => {
    try {
      await axios.post(`${API_URL}/api/auth/logout`, {}, {
        withCredentials: true
      });
      navigate('/login');
    } catch (error) {
      console.error('Logout failed:', error);
      navigate('/login');
    }
  };

  const allowedMenus = menuItems.filter((item) => item.route || item.submenus.length > 0);

  useEffect(() => {
    const parent = activeParentId
      ? menuRecords.find((item) => item.id === activeParentId)
      : null;
    if (parent) {
      setExpandedMenus((current) => current.includes(parent.id) ? current : [...current, parent.id]);
    }
  }, [menuRecords, location.pathname, activeParentId]);

  const toggleMenu = (menuId) => {
    setExpandedMenus((currentMenus) => (
      currentMenus.includes(menuId)
        ? currentMenus.filter((id) => id !== menuId)
        : [...currentMenus, menuId]
    ));
  };

  const handleParentMenuClick = (item) => {
    if (item.submenus.length > 0) {
      setExpandedMenus((current) => current.includes(item.id) ? current : [...current, item.id]);
      const firstRoutedSubmenu = item.submenus.find((submenu) => submenu.route);
      if (firstRoutedSubmenu && firstRoutedSubmenu.id !== currentMenuRecord?.id) {
        navigate(firstRoutedSubmenu.route);
      } else if (!firstRoutedSubmenu && item.route) {
        navigate(item.route);
      }
    } else if (item.route) {
      navigate(item.route);
    }
  };

  const selectSubmenu = (menuId, submenu) => {
    if (submenu.route) navigate(submenu.route);
    setExpandedMenus((currentMenus) => (
      currentMenus.includes(menuId) ? currentMenus : [...currentMenus, menuId]
    ));
  };

  const renderContent = () => {
    switch(activeMenu) {
      case 'Dashboard':
        return <DashboardOverview data={data} loading={loading} />;
      case 'Loom Monitoring':
        return <LoomMonitoring data={data} loading={loading} />;
      case 'Machine Master':
        return <MachineMasterScreen />;
      case 'Machine Group':
        return <GroupConfigScreen />;
      case 'Power Monitoring':
        return <PowerMonitoring data={data} loading={loading} />;
      case 'Long Stop Monitoring':
        return <LongStopMonitoring />;
      case 'H-Plant Monitoring':
        return <HPlantMonitoring data={data} loading={loading} />;
      case 'Compressor Monitoring':
        return <CompressorMonitoring data={data} loading={loading} />;
      case 'Analytics':
      case 'Production Analytics':
        return <Analytics data={data} loading={loading} />;
      case 'Long Stop Analysis':
        return <LongStopScreen />;
      case 'Group Performance':
        return <GroupPerformanceScreen />;
      case 'Weaver Analytics':
        return <WeaverAnalytics />;
      case 'Order/Beam/Warp':
        return <OrdersPage />;
      case 'Transactions':
      case 'Employee Management':
        return <EmployeeManagementScreen />;
      case 'Weaver Assignment':
        return <WeaverAssignmentScreen />;
      case 'Attendance':
        return <TransactionsPage />;
      case 'Reports':
      case 'Production Monitoring Report':
        return <ProductionMonitoringReport data={data} loading={loading} />;
      case 'Weaver Efficiency Report':
        return <WeaverEfficiencyReport data={data} loading={loading} />;
      case 'Shift Production Report':
        return <ShiftProductionReport data={data} loading={loading} />;
      case 'Machine Performance Report':
        return <MachinePerformanceReport data={data} loading={loading} />;
      case 'Shift Timings':
        return <SettingsPage activeTab="shifts" />;
      case 'Alert Thresholds':
        return <SettingsPage activeTab="thresholds" />;
      case 'Users':
        return <SettingsPage activeTab="users" />;
      case 'Roles':
        return <SettingsPage activeTab="roles" />;
      case 'Role Permissions':
        return <RolePermissionScreen canEdit={effectivePermissions.includes('api:roles.update') || effectivePermissions.includes('api:*')} />;
      case 'WhatsApp Notifications':
        return <SettingsPage activeTab="whatsapp" />;
      default:
        return <ComingSoon title={activeMenu} />;
    }
  };

  return (
    <div className="dashboard-shell flex h-screen bg-[#f3f8fe]">
      {/* Sidebar */}
      <aside className="dashboard-sidebar w-64 border-r border-slate-200 flex flex-col">
        <div className="dashboard-brand p-6 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="dashboard-brand-mark" aria-hidden="true">ST</div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">ScaleTextile</h1>
              <p className="text-xs mt-1">Factory operations</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-4">
          <ul className="space-y-1">
            {allowedMenus.map((item) => {
              const Icon = item.icon;
              const hasSubmenus = item.submenus.length > 0;
              const hasActiveSubmenu = item.submenus.some((submenu) => submenu.id === currentMenuRecord?.id);
              const isExpanded = expandedMenus.includes(item.id);
              const isActiveParent = currentMenuRecord?.id === item.id || currentMenuRecord?.parent_id === item.id;
              return (
                <li key={item.id}>
                  <div
                    className={`flex items-center rounded-md transition-colors ${
                      isActiveParent
                        ? 'bg-blue-700 text-white shadow-sm'
                        : hasActiveSubmenu
                          ? 'bg-blue-50 text-blue-800'
                          : 'text-gray-700 hover:bg-slate-100'
                    }`}
                  >
                    <button
                      onClick={() => handleParentMenuClick(item)}
                      className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left"
                      data-testid={`menu-${item.name.toLowerCase().replace(/[\/\s]/g, '-')}`}
                    >
                      <Icon size={20} />
                      <span className="text-sm font-medium">{item.name}</span>
                    </button>
                    {hasSubmenus && (
                      <button
                        type="button"
                        onClick={() => toggleMenu(item.id)}
                        className={`mr-2 rounded p-1.5 transition-colors ${
                          isActiveParent
                            ? 'hover:bg-blue-600'
                            : 'hover:bg-blue-100'
                        }`}
                        aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${item.name} menu`}
                        aria-expanded={isExpanded}
                        aria-controls={`submenu-${item.id}`}
                        data-testid={`toggle-${item.name.toLowerCase().replace(/[\/\s]/g, '-')}`}
                      >
                        {isExpanded ? <CaretDown size={16} weight="bold" /> : <CaretRight size={16} weight="bold" />}
                      </button>
                    )}
                  </div>
                  {/* Submenus */}
                  {hasSubmenus && isExpanded && (
                      <ul id={`submenu-${item.id}`} className="ml-5 mt-1 space-y-1 border-l-2 border-blue-100 pl-3">
                        {item.submenus.map((submenu) => (
                          <li key={submenu.id}>
                            <button
                              onClick={() => selectSubmenu(item.id, submenu)}
                              aria-current={currentMenuRecord?.id === submenu.id ? 'page' : undefined}
                              className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                                currentMenuRecord?.id === submenu.id
                                  ? 'bg-blue-600 text-white font-semibold shadow-sm'
                                  : 'text-slate-600 hover:bg-blue-50 hover:text-blue-800'
                              }`}
                            >
                            {submenu.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="dashboard-user p-4 border-t border-slate-200">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold" style={{ backgroundColor: 'rgb(29, 78, 216)' }}>
              {user?.name?.charAt(0) || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{user?.name}</p>
              <p className="text-xs text-gray-500 truncate">{user?.role?.name}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-4 py-2 text-red-600 hover:bg-red-50 rounded-md transition-colors"
            data-testid="logout-button"
          >
            <SignOut size={18} />
            <span className="text-sm font-medium">Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="dashboard-main flex-1 overflow-auto">
        <div className="dashboard-main-inner p-6">
          <header className="dashboard-page-heading mb-6">
            <div>
              <p className="dashboard-eyebrow">ScaleTextile / Operations</p>
              <h2 className="text-2xl font-bold tracking-tight">{activeMenu}</h2>
            </div>
            <span className="dashboard-live-status"><span aria-hidden="true" />Live factory data</span>
          </header>

          <div className={`dashboard-content${loading || loadError ? ' dashboard-content-is-loading' : ''}`} aria-busy={loading}>
            <div className="dashboard-outlet-content">{renderContent()}</div>
            {(loading || loadError) && (
              <div className="dashboard-loading-overlay" role={loadError ? 'alert' : 'status'} aria-live="polite">
                {loading ? (
                  <>
                    <span className="dashboard-loading-spinner" aria-hidden="true" />
                    <span>Loading {activeMenu.toLowerCase()} data…</span>
                  </>
                ) : (
                  <>
                    <span>Couldn&apos;t load {activeMenu.toLowerCase()} data.</span>
                    <button className="dashboard-retry-button" onClick={() => { forceRefreshMenu.current = activeMenu; setRequestVersion((version) => version + 1); }}>
                      Try again
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function DashboardOverview({ data }) {
  const navigate = useNavigate();

  // Extract data with real backend fallback mapping
  const totalFabric = data.totalFabricProduced !== undefined ? data.totalFabricProduced : (data.production?.total_meters || 0);
  const avgEfficiency = data.avgEfficiency !== undefined ? data.avgEfficiency : (data.production?.avg_efficiency || 0);
  const totalStops = data.totalStops !== undefined ? data.totalStops : (data.looms ? data.looms.reduce((sum, l) => sum + (l.stops || 0), 0) : 0);
  const worstGroup = data.worstGroup || 'Group 2';
  const totalPower = data.totalFactorykWh || data.power_consumption || 672;
  const activeLongStops = data.alertsSummary?.longStops || (data.topLongStops ? data.topLongStops.length : 0);
  const offlineLooms = data.alertsSummary?.loomOffline || (data.looms ? data.looms.filter(l => l.status === 'offline').length : 0);
  const powerAlerts = data.alertsSummary?.powerAlerts || 0;
  const totalAlerts = activeLongStops + offlineLooms + powerAlerts;

  const loomGroupData = data.loomGroupProduction || [];
  const powerData = data.powerData || [];
  const articleData = data.articleInsights || [];
  const weaverData = data.weaverInsights || [];
  const hourlyData = data.hourlyEfficiency || [];
  const longStopsData = data.topLongStops || [];

  return (
    <div className="dashboard-overview space-y-6 pb-6">
      {/* ROW 1: KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Fabric Produced */}
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg border-l-4 border-blue-600 p-6 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="text-xs font-medium text-gray-600 uppercase tracking-wider">Total Fabric (30d)</p>
              <p className="text-4xl font-extrabold tracking-tight mt-2" style={{ color: 'rgb(29, 78, 216)', fontFamily: 'system-ui, -apple-system' }}>
                {totalFabric.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-1">m</p>
            </div>
            <div className="p-3 bg-blue-500 rounded-lg">
              <Target size={24} color="white" weight="bold" />
            </div>
          </div>
          <div className="bg-blue-200 rounded-full px-3 py-1 inline-block">
            <span className="text-xs font-semibold text-blue-900">Avg Eff: {avgEfficiency.toFixed(1)}%</span>
          </div>
        </div>

        {/* Card 2: Total Stops */}
        <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-lg border-l-4 border-red-600 p-6 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="text-xs font-medium text-gray-600 uppercase tracking-wider">Total Stops</p>
              <p className="text-4xl font-extrabold tracking-tight mt-2 text-red-600" style={{ fontFamily: 'system-ui, -apple-system' }}>
                {totalStops}
              </p>
            </div>
            <div className="p-3 bg-red-500 rounded-lg">
              <Warning size={24} color="white" weight="bold" />
            </div>
          </div>
          <div className="bg-red-200 rounded-full px-3 py-1 inline-block">
            <span className="text-xs font-semibold text-red-900">Worst: {worstGroup}</span>
          </div>
        </div>

        {/* Card 3: Total Power Consumption */}
        <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-lg border-l-4 border-amber-600 p-6 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="text-xs font-medium text-gray-600 uppercase tracking-wider">Power Used (30d)</p>
              <p className="text-4xl font-extrabold tracking-tight mt-2" style={{ color: '#f59e0b', fontFamily: 'system-ui, -apple-system' }}>
                {totalPower.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-1">kWh</p>
            </div>
            <div className="p-3 bg-amber-500 rounded-lg">
              <Lightning size={24} color="white" weight="bold" />
            </div>
          </div>
          <div className="bg-amber-200 rounded-full px-3 py-1 inline-block">
            <span className="text-xs font-semibold text-amber-900">Loom 60% / Comp 40%</span>
          </div>
        </div>

        {/* Card 4: Active Alerts */}
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg border-l-4 border-purple-600 p-6 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="text-xs font-medium text-gray-600 uppercase tracking-wider">Active Alerts</p>
              <p className="text-4xl font-extrabold tracking-tight mt-2 text-purple-600" style={{ fontFamily: 'system-ui, -apple-system' }}>
                {totalAlerts}
              </p>
            </div>
            <div className="p-3 bg-purple-500 rounded-lg">
              <AcornIcon size={24} color="white" weight="bold" />
            </div>
          </div>
          <div className="bg-purple-200 rounded-full px-3 py-1 inline-block">
            <span className="text-xs font-semibold text-purple-900">{activeLongStops}S / {offlineLooms}L / {powerAlerts}P</span>
          </div>
        </div>
      </div>

      {/* ROW 2: PRODUCTION CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-lg border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Factory size={24} color="rgb(29, 78, 216)" weight="bold" />
            <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Production & Efficiency (30 Days)</h3>
          </div>
          <ReactEChartsCore
            echarts={echarts}
            option={getProductionEfficiencyChart(loomGroupData)}
            style={{ height: 320 }}
          />
        </div>

        {/* Right: Gauge Chart - Avg Efficiency */}
        <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Target size={24} color="rgb(29, 78, 216)" weight="bold" />
            <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Overall Efficiency</h3>
          </div>
          <ReactEChartsCore
            echarts={echarts}
            option={getEfficiencyGaugeChart(avgEfficiency)}
            style={{ height: 320 }}
          />
        </div>
      </div>

      {/* ROW 3: POWER CONSUMPTION */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Line Chart */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Lightning size={24} color="rgb(29, 78, 216)" weight="bold" />
            <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>kWh Trend (30 Days)</h3>
          </div>
          <ReactEChartsCore
            echarts={echarts}
            option={getEnergyTrendChartOption(powerData)}
            style={{ height: 280 }}
          />
        </div>

        {/* Right: 3 Small Cards */}
        <div className="space-y-3">
          <div
            onClick={() => navigate('/dashboard', { state: { activeMenu: 'Power Monitoring' } })}
            className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4 cursor-pointer hover:shadow-md transition-all border border-blue-200"
          >
            <div className="flex items-center gap-2 mb-2">
              <Factory size={18} color="rgb(29, 78, 216)" weight="bold" />
              <p className="text-xs text-gray-600 font-medium">Factory Total</p>
            </div>
            <p className="text-2xl font-extrabold text-blue-600" style={{ fontFamily: 'system-ui, -apple-system' }}>{(data.totalFactorykWh || 3250).toLocaleString()}</p>
            <p className="text-xs text-gray-500 mt-1">kWh</p>
          </div>
          <div
            onClick={() => navigate('/dashboard', { state: { activeMenu: 'Power Monitoring' } })}
            className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-4 cursor-pointer hover:shadow-md transition-all border border-green-200"
          >
            <div className="flex items-center gap-2 mb-2">
              <Lightning size={18} color="#10b981" weight="bold" />
              <p className="text-xs text-gray-600 font-medium">Loom Usage</p>
            </div>
            <p className="text-2xl font-extrabold text-green-600" style={{ fontFamily: 'system-ui, -apple-system' }}>{(data.loomkWh || 1950).toLocaleString()}</p>
            <p className="text-xs text-gray-500 mt-1">kWh</p>
          </div>
          <div
            onClick={() => navigate('/dashboard', { state: { activeMenu: 'Power Monitoring' } })}
            className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-4 cursor-pointer hover:shadow-md transition-all border border-orange-200"
          >
            <div className="flex items-center gap-2 mb-2">
              <Wind size={18} color="#f97316" weight="bold" />
              <p className="text-xs text-gray-600 font-medium">Compressor</p>
            </div>
            <p className="text-2xl font-extrabold text-orange-600" style={{ fontFamily: 'system-ui, -apple-system' }}>{(data.compressorkWh || 1300).toLocaleString()}</p>
            <p className="text-xs text-gray-500 mt-1">kWh</p>
          </div>
        </div>
      </div>

      {/* ROW 4: ARTICLE & WEAVER INSIGHTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Top Articles */}
        <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Package size={24} color="rgb(29, 78, 216)" weight="bold" />
            <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Top Articles (30d)</h3>
          </div>
          <ReactEChartsCore
            echarts={echarts}
            option={getArticleChartOption(articleData)}
            style={{ height: 300 }}
          />
        </div>

        {/* Right: Weaver Efficiency */}
        <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Users size={24} color="rgb(29, 78, 216)" weight="bold" />
            <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Top Weavers by Efficiency</h3>
          </div>
          <ReactEChartsCore
            echarts={echarts}
            option={getWeaverChartOption(weaverData)}
            style={{ height: 300 }}
          />
        </div>
      </div>

      {/* ROW 5: HOURLY EFFICIENCY TODAY */}
      <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <ChartBar size={24} color="rgb(29, 78, 216)" weight="bold" />
          <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Efficiency by Hour (Today)</h3>
        </div>
        <ReactEChartsCore
          echarts={echarts}
          option={getHourlyEfficiencyChartOption(hourlyData)}
          style={{ height: 300 }}
        />
      </div>

      {/* ROW 6: TOP 10 LONG STOPS */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Warning size={24} color="#ef4444" weight="bold" />
            <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Top 10 Long Stops</h3>
          </div>
        </div>
        {longStopsData.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">Machine</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">Duration</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">Reason</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">Weaver</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {longStopsData.map((stop, idx) => (
                  <tr
                    key={idx}
                    onClick={() => navigate('/dashboard', { state: { activeMenu: 'Long Stop Analysis', loomId: stop.loomId } })}
                    className="hover:bg-blue-50 transition-colors cursor-pointer group"
                  >
                    <td className="px-6 py-4">
                      <span className="font-mono font-bold text-lg group-hover:text-blue-600 transition">{stop.loomNumber}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-semibold text-red-600">{Math.round(stop.duration)}m</span>
                    </td>
                    <td className="px-6 py-4 text-gray-700">{stop.reason}</td>
                    <td className="px-6 py-4 text-gray-600">{stop.weaver}</td>
                    <td className="px-6 py-4 text-gray-500 text-sm">{new Date(stop.date).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-12 text-center">
            <p className="text-gray-500 text-lg">✓ No long stops recorded</p>
          </div>
        )}
      </div>
    </div>
  );
}
// Chart Option Functions

const chartPalette = {
  ink: '#17324d',
  muted: '#718496',
  grid: '#e8eef3',
  blue: '#3978a8',
  teal: '#2c9b88',
  surface: '#ffffff'
};

function getChartBaseOptions() {
  return {
    animationDuration: 650,
    animationEasing: 'cubicOut',
    textStyle: { fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif', color: chartPalette.muted },
    tooltip: {
      trigger: 'axis',
      backgroundColor: chartPalette.ink,
      borderWidth: 0,
      padding: [10, 12],
      textStyle: { color: chartPalette.surface, fontSize: 12 },
      axisPointer: { type: 'line', lineStyle: { color: '#9aafbf', type: 'dashed' } }
    },
    grid: { left: 12, right: 16, top: 28, bottom: 22, containLabel: true },
    xAxis: {
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: chartPalette.muted, fontSize: 11, margin: 12 },
      splitLine: { show: false }
    },
    yAxis: {
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: chartPalette.muted, fontSize: 11 },
      splitLine: { lineStyle: { color: chartPalette.grid, type: 'dashed' } }
    }
  };
}

function getProductionEfficiencyChart(data) {
  const base = getChartBaseOptions();
  return {
    ...base,
    tooltip: {
      ...base.tooltip,
      formatter: (items) => items.map((item) => `${item.marker} ${item.seriesName}: ${Number(item.value).toLocaleString()}${item.seriesName.includes('Efficiency') ? '%' : ' m'}`).join('<br/>')
    },
    legend: {
      data: ['Production (m)', 'Efficiency (%)'],
      top: 0,
      right: 8,
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: chartPalette.muted, fontSize: 11 }
    },
    xAxis: { ...base.xAxis, type: 'category', data: data.map(d => d.group || 'Unknown'), boundaryGap: true },
    yAxis: [
      { ...base.yAxis, type: 'value', name: 'Fabric (m)', nameTextStyle: { color: chartPalette.muted, fontSize: 10 } },
      { ...base.yAxis, type: 'value', name: 'Efficiency (%)', max: 100, splitLine: { show: false }, nameTextStyle: { color: chartPalette.muted, fontSize: 10 } }
    ],
    series: [
      {
        name: 'Production (m)',
        type: 'bar',
        data: data.map(d => d.fabricLength || 0),
        barMaxWidth: 28,
        itemStyle: { color: chartPalette.blue, borderRadius: [5, 5, 0, 0] },
        emphasis: { itemStyle: { color: chartPalette.teal } },
        yAxisIndex: 0
      },
      {
        name: 'Efficiency (%)',
        type: 'line',
        data: data.map(d => d.efficiency || 0),
        smooth: 0.35,
        symbol: 'circle',
        symbolSize: 7,
        lineStyle: { width: 3, color: chartPalette.teal },
        itemStyle: { color: chartPalette.teal, borderColor: chartPalette.surface, borderWidth: 2 },
        yAxisIndex: 1
      }
    ],
    grid: { left: 16, right: 24, top: 42, bottom: 20, containLabel: true }
  };
}

function getEfficiencyGaugeChart(efficiency) {
  const value = Math.max(0, Math.min(Number(efficiency) || 0, 100));
  return {
    animationDuration: 850,
    series: [{
      type: 'gauge',
      radius: '88%',
      center: ['50%', '55%'],
      startAngle: 210,
      endAngle: -30,
      min: 0,
      max: 100,
      splitNumber: 4,
      progress: { show: true, width: 15, roundCap: true, itemStyle: { color: chartPalette.teal } },
      axisLine: { lineStyle: { width: 15, color: [[1, chartPalette.grid]], cap: 'round' } },
      pointer: { show: false },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: { distance: 20, color: chartPalette.muted, fontSize: 10 },
      anchor: { show: false },
      title: { show: true, offsetCenter: [0, '35%'], color: chartPalette.muted, fontSize: 12 },
      detail: {
        valueAnimation: true,
        offsetCenter: [0, '-5%'],
        formatter: '{value}%',
        color: chartPalette.ink,
        fontSize: 34,
        fontWeight: 700
      },
      data: [{ value, name: 'Average efficiency' }]
    }]
  };
}

function getLoomGroupChartOption(data) {
  const base = getChartBaseOptions();
  return {
    ...base,
    xAxis: { ...base.xAxis, type: 'category', data: data.map(d => d.group || 'Unknown'), axisLabel: { ...base.xAxis.axisLabel, rotate: 35 } },
    yAxis: { ...base.yAxis, type: 'value', name: 'Fabric length (m)' },
    series: [{ type: 'bar', data: data.map(d => d.fabricLength || 0), barMaxWidth: 30, itemStyle: { color: chartPalette.blue, borderRadius: [5, 5, 0, 0] }, emphasis: { itemStyle: { color: chartPalette.teal } } }]
  };
}

function getDailyProductionChartOption(data) {
  const base = getChartBaseOptions();
  const dates = data.map(d => d.date || '');
  return {
    ...base,
    xAxis: { ...base.xAxis, type: 'category', data: dates, axisLabel: { ...base.xAxis.axisLabel, interval: Math.floor(dates.length / 7) || 0 } },
    yAxis: { ...base.yAxis, type: 'value', name: 'Fabric (m)' },
    series: [{
      type: 'line', data: data.map(d => d.fabricLength || 0), smooth: 0.35, showSymbol: false,
      lineStyle: { width: 3, color: chartPalette.blue },
      itemStyle: { color: chartPalette.blue },
      areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(57,120,168,0.24)' }, { offset: 1, color: 'rgba(57,120,168,0.02)' }] } }
    }]
  };
}

function getEnergyTrendChartOption(data) {
  const base = getChartBaseOptions();
  const dates = data.map(d => d.date || '');
  return {
    ...base,
    xAxis: { ...base.xAxis, type: 'category', data: dates, axisLabel: { ...base.xAxis.axisLabel, interval: Math.floor(dates.length / 7) || 0 } },
    yAxis: { ...base.yAxis, type: 'value', name: 'kWh' },
    series: [{
      type: 'line', data: data.map(d => d.kWh || 0), smooth: 0.35, showSymbol: false,
      lineStyle: { width: 3, color: chartPalette.teal },
      itemStyle: { color: chartPalette.teal },
      areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(44,155,136,0.22)' }, { offset: 1, color: 'rgba(44,155,136,0.02)' }] } }
    }]
  };
}

function getArticleChartOption(data) {
  const base = getChartBaseOptions();
  const topArticles = data.slice(0, 8);
  return {
    ...base,
    tooltip: { ...base.tooltip, axisPointer: { type: 'shadow' } },
    xAxis: { ...base.xAxis, type: 'value', name: 'Fabric produced (m)' },
    yAxis: { ...base.yAxis, type: 'category', data: topArticles.map(d => d.article || 'Unknown'), inverse: true, axisLabel: { ...base.yAxis.axisLabel, width: 100, overflow: 'truncate' } },
    series: [{
      type: 'bar', data: topArticles.map(d => d.fabricLength || 0), barMaxWidth: 20,
      itemStyle: { color: chartPalette.blue, borderRadius: [0, 5, 5, 0] },
      emphasis: { itemStyle: { color: chartPalette.teal } },
      label: { show: true, position: 'right', color: chartPalette.muted, fontSize: 10, formatter: ({ value }) => Number(value).toLocaleString() }
    }],
    grid: { left: 8, right: 38, top: 18, bottom: 18, containLabel: true }
  };
}

function getWeaverChartOption(data) {
  const base = getChartBaseOptions();
  const topWeavers = data.slice(0, 10);
  return {
    ...base,
    tooltip: { ...base.tooltip, axisPointer: { type: 'shadow' }, formatter: (items) => `${items[0].name}<br/>Efficiency: ${items[0].value}%` },
    xAxis: { ...base.xAxis, type: 'category', data: topWeavers.map(d => d.weaver || 'Unknown'), axisLabel: { ...base.xAxis.axisLabel, interval: 0, rotate: 30 } },
    yAxis: { ...base.yAxis, type: 'value', name: 'Efficiency (%)', max: 100 },
    series: [{
      type: 'bar', data: topWeavers.map(d => d.efficiency || 0), barMaxWidth: 24,
      itemStyle: { color: chartPalette.teal, borderRadius: [5, 5, 0, 0] },
      emphasis: { itemStyle: { color: chartPalette.blue } }
    }],
    grid: { left: 16, right: 12, top: 28, bottom: 38, containLabel: true }
  };
}

function getHourlyEfficiencyChartOption(data) {
  const base = getChartBaseOptions();
  return {
    ...base,
    xAxis: { ...base.xAxis, type: 'category', data: data.map((_, i) => `${String(i).padStart(2, '0')}:00`), axisLabel: { ...base.xAxis.axisLabel, interval: 2 } },
    yAxis: { ...base.yAxis, type: 'value', name: 'Efficiency (%)', min: 0, max: 100 },
    series: [{
      type: 'line', data: data.map(d => d.efficiency || 0), smooth: 0.35, showSymbol: false,
      lineStyle: { width: 3, color: chartPalette.blue },
      itemStyle: { color: chartPalette.blue },
      areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(57,120,168,0.22)' }, { offset: 1, color: 'rgba(57,120,168,0.02)' }] } },
      markLine: { silent: true, symbol: 'none', lineStyle: { color: chartPalette.teal, type: 'dashed', width: 1 }, label: { formatter: 'Target 80%', color: chartPalette.teal, fontSize: 10 }, data: [{ yAxis: 80 }] }
    }]
  };
}

// Helper Components
function PowerMeterCard({ label, value, max, icon, onClick }) {
  const percentage = Math.min((value / max) * 100, 100);
  const getColor = () => {
    if (percentage > 80) return '#ef4444';
    if (percentage > 60) return '#f59e0b';
    return '#10b981';
  };

  return (
    <div
      onClick={onClick}
      className="bg-white rounded-lg border border-slate-200 p-6 cursor-pointer hover:shadow-md transition-shadow"
    >
      <div className="flex items-center gap-2 mb-3">
        <span className="text-2xl">{icon}</span>
        <p className="text-sm font-medium text-gray-600">{label}</p>
      </div>
      <p className="text-2xl font-bold font-mono mb-3">{value.toFixed(0)} kWh</p>
      <div className="w-full bg-gray-200 rounded-full h-2 mb-1 overflow-hidden">
        <div
          className="h-2 rounded-full transition-all"
          style={{ width: `${percentage}%`, backgroundColor: getColor() }}
        ></div>
      </div>
      <p className="text-xs text-gray-500">{Math.round(percentage)}% of {max.toFixed(0)} kWh</p>
    </div>
  );
}

function AlertCard({ label, count, color, onClick }) {
  return (
    <div
      onClick={onClick}
      className="bg-white rounded-lg border border-slate-200 p-4 cursor-pointer hover:shadow-md transition-shadow text-center"
    >
      <p className="text-xs font-medium text-gray-500 mb-2">{label}</p>
      <p className="text-3xl font-bold font-mono" style={{ color }}>
        {count}
      </p>
    </div>
  );
}
function formatDuration(secs) {
  if (!secs || secs <= 0) return '0s';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s > 0 ? s + 's' : ''}`.trim();
  return `${s}s`;
}

function LoomMonitoring({ data }) {
  const [filters, setFilters] = React.useState({
    date: '',
    shift: 'all',
    search: '',
    weaver: 'all',
    loomGroup: 'all'
  });
  const [appliedFilters, setAppliedFilters] = React.useState(filters);
  const [selectedLoom, setSelectedLoom] = React.useState(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [loomTimeline, setLoomTimeline] = React.useState(null);
  const [autoRefresh, setAutoRefresh] = React.useState(true);
  const [loomStats, setLoomStats] = React.useState({});
  const [statsLoading, setStatsLoading] = React.useState(false);
  const [loomsLoading, setLoomsLoading] = React.useState(false);
  const [loomGroups, setLoomGroups] = React.useState([]);
  const [groupsLoading, setGroupsLoading] = React.useState(false);
  const [sortConfig, setSortConfig] = React.useState({ key: 'loom_number', direction: 'asc' });
  const [shiftSettings, setShiftSettings] = React.useState(null);
  
  // View mode switcher: 'cards' (Modern UI) | 'table' (Control Room Table)
  const [viewMode, setViewMode] = React.useState('cards');
  // Fixed project number font: Barlow Condensed
  const numberFont = 'font-barlow';

  const [loomsList, setLoomsList] = React.useState(data.looms || []);
  const [hasFetched, setHasFetched] = React.useState(false);

  React.useEffect(() => {
    if (data.looms && data.looms.length > 0 && !hasFetched) {
      setLoomsList(data.looms);
    }
  }, [data.looms, hasFetched]);

  React.useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await axios.get(`${API_URL}/api/settings`, { withCredentials: true });
        setShiftSettings(response.data.settings?.shift_timings);
      } catch (error) {
        console.error('Failed to fetch settings:', error);
      }
    };
    fetchSettings();
  }, []);

  const getShiftFromTime = React.useCallback((dateInput) => {
    if (!shiftSettings) return 'A';
    const date = new Date(dateInput);
    const currentMins = date.getHours() * 60 + date.getMinutes();

    for (const [key, timing] of Object.entries(shiftSettings)) {
      const [sH, sM] = timing.start.split(':').map(Number);
      const [eH, eM] = timing.end.split(':').map(Number);
      const start = sH * 60 + sM;
      const end = eH * 60 + eM;

      if (start < end) {
        if (currentMins >= start && currentMins < end) return key.replace('shift_', '').toUpperCase();
      } else {
        if (currentMins >= start || currentMins < end) return key.replace('shift_', '').toUpperCase();
      }
    }
    return 'A';
  }, [shiftSettings]);

  const fetchLoomsData = React.useCallback(async (filterParams) => {
    try {
      setLoomsLoading(true);
      let queryParams = [];
      if (filterParams.date) queryParams.push(`date=${filterParams.date}`);
      if (filterParams.shift && filterParams.shift !== 'all') queryParams.push(`shift=${filterParams.shift}`);
      if (filterParams.loomGroup && filterParams.loomGroup !== 'all') queryParams.push(`group=${filterParams.loomGroup}`);
      if (filterParams.weaver && filterParams.weaver !== 'all') queryParams.push(`weaver=${filterParams.weaver}`);

      const queryString = queryParams.length > 0 ? `?${queryParams.join('&')}` : '';
      const response = await axios.get(`${API_URL}/api/looms${queryString}`, { withCredentials: true });

      setLoomsList(response.data.looms || []);
      setHasFetched(true);
    } catch (error) {
      console.error('Failed to fetch looms:', error);
    } finally {
      setLoomsLoading(false);
    }
  }, []);

  const handleApplyFilters = () => {
    setAppliedFilters(filters);
    fetchLoomsData(filters);
  };

  const requestSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getSortIcon = (key) => {
    if (sortConfig.key !== key) return <span className="text-gray-500 opacity-30 ml-1">↕</span>;
    return sortConfig.direction === 'asc' ? <span className="text-white ml-1">↑</span> : <span className="text-white ml-1">↓</span>;
  };

  const looms = hasFetched ? loomsList : (data.looms || loomsList || []);

  // Fetch loom groups on mount
  React.useEffect(() => {
    const fetchLoomGroups = async () => {
      try {
        setGroupsLoading(true);
        const response = await axios.get(`${API_URL}/api/groups`, {
          withCredentials: true
        });
        setLoomGroups(response.data.groups || []);
      } catch (error) {
        console.error('Failed to fetch loom groups:', error);
      } finally {
        setGroupsLoading(false);
      }
    };
    
    fetchLoomGroups();
  }, []);

  // Auto refresh every 5 minutes
  React.useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchLoomsData(appliedFilters);
    }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [autoRefresh, appliedFilters, fetchLoomsData]);

  // Fetch detailed stats for looms in parallel
  React.useEffect(() => {
    const fetchLoomStats = async () => {
      if (!looms || looms.length === 0) return;
      setStatsLoading(true);
      
      try {
        const requests = looms.map(loom =>
          axios.get(`${API_URL}/api/looms/${loom._id}/timeline?date=${appliedFilters.date || loom.date || ''}`, { withCredentials: true })
            .then(res => ({ id: loom._id, timeline: res.data.timeline || [], loom }))
            .catch(() => ({ id: loom._id, timeline: [], loom }))
        );
        const results = await Promise.all(requests);
        const statsMap = {};
        results.forEach(item => {
          if (item.timeline && item.timeline.length > 0) {
            statsMap[item.id] = calculateLoomStats(item.timeline, item.loom);
          }
        });
        setLoomStats(statsMap);
      } catch (err) {
        console.error('Error fetching loom stats:', err);
      } finally {
        setStatsLoading(false);
      }
    };

    fetchLoomStats();
  }, [looms, appliedFilters.date]);

  // Calculate comprehensive statistics from timeline
  const calculateLoomStats = (timeline, loom) => {
    const last24h = timeline.slice(-288) || [];
    
    if (last24h.length === 0) {
      return getDefaultStats(appliedFilters.date || loom.date);
    }

    const runningLogs = last24h.filter(t => t.status === 'running');
    const runTimeMinutes = runningLogs.length * 5;
    const runTimeHours = Math.floor(runTimeMinutes / 60);
    const runTimeMin = runTimeMinutes % 60;

    const totalPicksInTimeline = last24h.reduce((sum, t) => sum + (t.picks || 0), 0);
    const pickRate = runningLogs.length > 0 ? (totalPicksInTimeline / (runningLogs.length * 5)).toFixed(1) : 0;

    let totalStops = 0;
    let warpStops = 0;
    let fillingStops = 0;
    let otherStops = 0;
    let currentStop = null;

    last24h.forEach((log) => {
      if (log.status === 'stopped' || log.stop_reason) {
        if (!currentStop) {
          currentStop = { reason: log.stop_reason };
        }
      } else if (currentStop) {
        totalStops++;
        if (currentStop.reason === 'warp_break') warpStops++;
        else if (currentStop.reason === 'filling_break') fillingStops++;
        else otherStops++;
        currentStop = null;
      }
    });

    const fabricLength = (totalPicksInTimeline / 170).toFixed(1);
    const recentLog = last24h[last24h.length - 1];
    const shift = recentLog ? getShiftFromTime(recentLog.timestamp) : (loom.shift || getShiftFromTime(new Date()));

    let starts = 0;
    for (let i = 1; i < last24h.length; i++) {
      const prevStatus = last24h[i - 1].status;
      const currStatus = last24h[i].status;
      if ((prevStatus === 'stopped' || prevStatus === 'waiting') && currStatus === 'running') {
        starts++;
      }
    }

    return {
      pickRate: parseFloat(pickRate),
      efficiency: loom.efficiency || 0,
      runTime: { hours: runTimeHours, minutes: runTimeMin },
      date: appliedFilters.date || loom.date,
      shift,
      totalPicks: loom.current_picks || loom.picks || 0,
      fabricLength: parseFloat(fabricLength),
      totalStops: loom.stops !== undefined ? Number(loom.stops) : totalStops,
      warpStops: loom.warp !== undefined ? Number(loom.warp) : warpStops,
      warptime: Number(loom.warptime || 0),
      warpcmpx: Number(loom.warpcmpx || 0),
      fillingStops: loom.filling !== undefined ? Number(loom.filling) : fillingStops,
      fillingtime: Number(loom.fillingtime || 0),
      fillingcmpx: Number(loom.fillingcmpx || 0),
      otherStops: loom.other !== undefined ? Number(loom.other) : otherStops,
      othertime: Number(loom.othertime || 0),
      othercmpx: Number(loom.othercmpx || 0),
      stopstime: Number(loom.stopstime || 0),
      runningtime: Number(loom.runningtime || runTimeMinutes * 60),
      starts,
      rpm: loom.rpm || loom.speed || 0,
      article: loom.article || loom.article_id?.article_code || loom.article_id?.name || 'General'
    };
  };

  const getStatsForLoom = React.useCallback((loom) => {
    if (!loom) return getDefaultStats(appliedFilters.date);

    const timelineStats = loomStats[loom._id];
    if (timelineStats && (timelineStats.totalPicks > 0 || timelineStats.rpm > 0)) {
      return {
        ...timelineStats,
        warptime: Number(loom.warptime || timelineStats.warptime || 0),
        warpcmpx: Number(loom.warpcmpx || timelineStats.warpcmpx || 0),
        fillingtime: Number(loom.fillingtime || timelineStats.fillingtime || 0),
        fillingcmpx: Number(loom.fillingcmpx || timelineStats.fillingcmpx || 0),
        othertime: Number(loom.othertime || timelineStats.othertime || 0),
        othercmpx: Number(loom.othercmpx || timelineStats.othercmpx || 0),
        stopstime: Number(loom.stopstime || timelineStats.stopstime || 0),
        runningtime: Number(loom.runningtime || timelineStats.runningtime || 0),
      };
    }

    const speed = Number(loom.speed || loom.rpm || 0);
    const efficiency = loom.efficiency !== undefined ? parseFloat(loom.efficiency) : 0;
    const totalPicks = Number(loom.picks || loom.current_picks || 0);
    const fabricLength = loom.meters !== undefined && loom.meters !== null ? parseFloat(loom.meters) : parseFloat(loom._length || 0);
    
    const warpStops = Number(loom.warp || 0);
    const warptime = Number(loom.warptime || 0);
    const warpcmpx = Number(loom.warpcmpx || 0);

    const fillingStops = Number(loom.filling || 0);
    const fillingtime = Number(loom.fillingtime || 0);
    const fillingcmpx = Number(loom.fillingcmpx || 0);

    const otherStops = Number(loom.other || 0);
    const othertime = Number(loom.othertime || 0);
    const othercmpx = Number(loom.othercmpx || 0);

    const totalStops = loom.stops !== undefined ? Number(loom.stops) : (warpStops + fillingStops + otherStops);
    const stopstime = Number(loom.stopstime || (warptime + fillingtime + othertime) || 0);
    
    const runSecs = Number(loom.runningtime || 0);
    const runHours = Math.floor(runSecs / 3600);
    const runMins = Math.floor((runSecs % 3600) / 60);
    
    const pickRate = speed > 0 ? Math.round(speed * (efficiency / 100)) : 0;
    const article = loom.article || loom.article_id?.article_code || loom.article_id?.name || 'General';
    const shift = loom.shift || 'A';
    const date = loom.date || appliedFilters.date || new Date().toISOString().split('T')[0];

    return {
      pickRate,
      efficiency,
      runTime: { hours: runHours, minutes: runMins },
      date,
      shift,
      totalPicks,
      fabricLength: Math.round(fabricLength * 10) / 10,
      totalStops,
      warpStops,
      warptime,
      warpcmpx,
      fillingStops,
      fillingtime,
      fillingcmpx,
      otherStops,
      othertime,
      othercmpx,
      stopstime,
      runningtime: runSecs,
      starts: Math.max(0, totalStops),
      rpm: speed,
      article
    };
  }, [loomStats, appliedFilters.date]);

  const getDefaultStats = (date) => ({
    pickRate: 0,
    efficiency: 0,
    runTime: { hours: 0, minutes: 0 },
    date: date || new Date().toISOString().split('T')[0],
    shift: getShiftFromTime(new Date()),
    totalPicks: 0,
    fabricLength: 0,
    totalStops: 0,
    warpStops: 0,
    warptime: 0,
    warpcmpx: 0,
    fillingStops: 0,
    fillingtime: 0,
    fillingcmpx: 0,
    otherStops: 0,
    othertime: 0,
    othercmpx: 0,
    stopstime: 0,
    runningtime: 0,
    starts: 0,
    rpm: 0,
    article: 'General'
  });

  // Filter looms safely
  const filteredLooms = React.useMemo(() => {
    return (looms || []).filter(loom => {
      if (!loom) return false;
      const stats = getStatsForLoom(loom);

      if (appliedFilters.search) {
        const query = appliedFilters.search.toLowerCase().trim();
        const numMatch = (loom.loom_number || '').toLowerCase().includes(query);
        const machMatch = String(loom.machine || '').toLowerCase().includes(query);
        const artMatch = (stats.article || '').toLowerCase().includes(query);
        if (!numMatch && !machMatch && !artMatch) return false;
      }

      if (appliedFilters.weaver && appliedFilters.weaver !== 'all') {
        const weaverName = loom.assigned_weaver || loom.assigned_weaver_id?.name;
        if (weaverName && weaverName !== appliedFilters.weaver) return false;
      }

      if (appliedFilters.loomGroup && appliedFilters.loomGroup !== 'all') {
        const groupVal = appliedFilters.loomGroup;
        const matchesName = loom.loom_group === groupVal;
        const groupObj = loomGroups.find(g => g._id === groupVal || g.name === groupVal);
        const matchesObj = groupObj && (loom.loom_group === groupObj.name || groupObj.looms?.some(l => (l._id === loom._id || l === loom._id || l.loom_number === loom.loom_number)));
        if (!matchesName && !matchesObj) return false;
      }

      if (appliedFilters.shift && appliedFilters.shift !== 'all') {
        const loomShift = loom.shift || stats.shift;
        if (loomShift && loomShift.toUpperCase() !== appliedFilters.shift.toUpperCase()) return false;
      }

      return true;
    });
  }, [looms, appliedFilters, getStatsForLoom, loomGroups]);

  // Sort looms
  if (sortConfig.key) {
    filteredLooms.sort((a, b) => {
      const statsA = getStatsForLoom(a);
      const statsB = getStatsForLoom(b);
      
      let aValue, bValue;

      switch (sortConfig.key) {
        case 'loom_number':
          return sortConfig.direction === 'asc' 
            ? a.loom_number.localeCompare(b.loom_number, undefined, { numeric: true })
            : b.loom_number.localeCompare(a.loom_number, undefined, { numeric: true });
        case 'article':
          aValue = statsA.article || '';
          bValue = statsB.article || '';
          return sortConfig.direction === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
        case 'pickRate':
          aValue = statsA.pickRate;
          bValue = statsB.pickRate;
          break;
        case 'efficiency':
          aValue = statsA.efficiency;
          bValue = statsB.efficiency;
          break;
        case 'runTime':
          aValue = (statsA.runTime.hours * 60) + statsA.runTime.minutes;
          bValue = (statsB.runTime.hours * 60) + statsB.runTime.minutes;
          break;
        case 'date':
          aValue = statsA.date;
          bValue = statsB.date;
          return sortConfig.direction === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
        case 'shift':
          aValue = statsA.shift;
          bValue = statsB.shift;
          return sortConfig.direction === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
        case 'totalPicks':
          aValue = statsA.totalPicks;
          bValue = statsB.totalPicks;
          break;
        case 'fabricLength':
          aValue = statsA.fabricLength;
          bValue = statsB.fabricLength;
          break;
        case 'totalStops':
          aValue = statsA.totalStops;
          bValue = statsB.totalStops;
          break;
        case 'warpStops':
          aValue = statsA.warpStops;
          bValue = statsB.warpStops;
          break;
        case 'fillingStops':
          aValue = statsA.fillingStops;
          bValue = statsB.fillingStops;
          break;
        case 'otherStops':
          aValue = statsA.otherStops;
          bValue = statsB.otherStops;
          break;
        case 'starts':
          aValue = statsA.starts;
          bValue = statsB.starts;
          break;
        case 'rpm':
          aValue = statsA.rpm;
          bValue = statsB.rpm;
          break;
        default:
          return 0;
      }

      if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }

  // Calculate KPIs
  const kpis = {
    avgEfficiency: filteredLooms.length > 0 ? (filteredLooms.reduce((sum, l) => sum + getStatsForLoom(l).efficiency, 0) / filteredLooms.length).toFixed(1) : '0.0',
    totalRunning: filteredLooms.filter(l => l.status === 'running' || getStatsForLoom(l).rpm > 0).length,
    totalPicks: filteredLooms.reduce((sum, l) => sum + getStatsForLoom(l).totalPicks, 0),
    fabricLength: filteredLooms.reduce((sum, l) => sum + getStatsForLoom(l).fabricLength, 0).toFixed(1),
    totalStops: filteredLooms.reduce((sum, l) => sum + getStatsForLoom(l).totalStops, 0),
    online: filteredLooms.filter(l => l.status !== 'offline').length,
    offline: filteredLooms.filter(l => l.status === 'offline').length
  };

  const handleRowClick = async (loom) => {
    setSelectedLoom(loom);
    setDrawerOpen(true);
    try {
      const response = await axios.get(`${API_URL}/api/looms/${loom._id}/timeline`, { withCredentials: true });
      setLoomTimeline(response.data.timeline);
    } catch (error) {
      console.error('Failed to fetch timeline:', error);
    }
  };

  const exportCSV = () => {
    const headers = [
      'Machine', 'Article', 'Pick (PPM)', 'Efficiency %', 'Run Time', 'Date', 'Shift',
      'Total Picks', 'Fabric Length (m)', 'Total Stops', 'Warp Stops', 'Warp Time', 'Warp CMPX',
      'Filling Stops', 'Filling Time', 'Filling CMPX', 'Other Stops', 'Other Time', 'Other CMPX',
      'Starts', 'Speed (RPM)'
    ];
    const rows = filteredLooms.map(l => {
      const stats = getStatsForLoom(l);
      return [
        l.loom_number,
        stats.article,
        stats.pickRate,
        stats.efficiency.toFixed(1),
        `${stats.runTime.hours}h ${stats.runTime.minutes}m`,
        stats.date,
        stats.shift,
        stats.totalPicks,
        stats.fabricLength,
        stats.totalStops,
        stats.warpStops,
        formatDuration(stats.warptime),
        stats.warpcmpx,
        stats.fillingStops,
        formatDuration(stats.fillingtime),
        stats.fillingcmpx,
        stats.otherStops,
        formatDuration(stats.othertime),
        stats.othercmpx,
        stats.starts,
        Math.round(stats.rpm)
      ];
    });
    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `loom-monitoring-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  const exportPDF = () => {
    alert('PDF export - Integration with jsPDF library needed');
  };

  return (
    <div className={`loom-monitoring-outlet${loomsLoading ? ' is-loading' : ''}`} aria-busy={loomsLoading}>
      <div className="loom-monitoring-content space-y-6">
      {/* Header Toolbar & Mode / Font Switchers */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <Factory size={24} className="text-blue-600" />
              Loom Control Room Monitoring
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">Real-time telemetry, stop metrics & production analytics</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 gap-1">
              <button
                onClick={() => setViewMode('cards')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  viewMode === 'cards'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                <SquaresFour size={16} />
                Modern Cards
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  viewMode === 'table'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Table size={16} />
                Control Table
              </button>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-6 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Date</label>
            <input
              type="date"
              value={filters.date}
              onChange={(e) => setFilters({...filters, date: e.target.value})}
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Shift</label>
            <select
              value={filters.shift}
              onChange={(e) => setFilters({...filters, shift: e.target.value})}
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="all">All Shifts</option>
              {shiftSettings ? (
                Object.entries(shiftSettings).map(([key, val]) => {
                  const id = key.replace('shift_', '').toUpperCase();
                  return <option key={key} value={id}>{val.name || `Shift ${id}`}</option>;
                })
              ) : (
                <>
                  <option value="A">Shift A</option>
                  <option value="B">Shift B</option>
                  <option value="C">Shift C</option>
                </>
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Loom Group</label>
            <select
              value={filters.loomGroup}
              onChange={(e) => setFilters({...filters, loomGroup: e.target.value})}
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="all">All Groups</option>
              {loomGroups.map(group => (
                <option key={group._id} value={group._id}>{group.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Search Machine</label>
            <input
              type="text"
              placeholder="Search machine/article..."
              value={filters.search}
              onChange={(e) => setFilters({...filters, search: e.target.value})}
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Weaver</label>
            <select
              value={filters.weaver}
              onChange={(e) => setFilters({...filters, weaver: e.target.value})}
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="all">All Weavers</option>
              {[...new Set(looms.map(l => l.assigned_weaver || l.assigned_weaver_id?.name).filter(Boolean))].map(name => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              onClick={handleApplyFilters}
              className="w-full px-4 py-2 text-white bg-blue-600 hover:bg-blue-700 rounded-md text-xs font-semibold shadow-sm transition-colors"
            >
              Apply Filters
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <KPICard label="Avg Efficiency" value={`${kpis.avgEfficiency}%`} color="#10b981" fontClass={numberFont} />
        <KPICard label="Total Running" value={kpis.totalRunning} color="rgb(29, 78, 216)" fontClass={numberFont} />
        <KPICard label="Total Picks" value={kpis.totalPicks.toLocaleString()} color="#8b5cf6" fontClass={numberFont} />
        <KPICard label="Fabric Length" value={`${kpis.fabricLength}m`} color="#f59e0b" fontClass={numberFont} />
        <KPICard label="Total Stops" value={kpis.totalStops} color="#ef4444" fontClass={numberFont} />
        <KPICard label="Online/Offline" value={`${kpis.online}/${kpis.offline}`} color="#64748b" fontClass={numberFont} />
      </div>

      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-white px-3 py-1.5 rounded-lg border border-slate-200">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded"
            />
            Auto-refresh (5m)
          </label>
          <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
            Showing {filteredLooms.length} Machines
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={exportCSV}
            className="px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 shadow-sm transition-colors flex items-center gap-1.5"
          >
            <FileText size={14} />
            Export CSV
          </button>
          <button
            onClick={exportPDF}
            className="px-3.5 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold hover:bg-rose-700 shadow-sm transition-colors flex items-center gap-1.5"
          >
            <FileText size={14} />
            Export PDF
          </button>
        </div>
      </div>

      {/* MAIN VIEW: Modern Cards View OR Control Table View */}
      {viewMode === 'cards' ? (
        /* MODERN UI CARDS VIEW */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredLooms.map(loom => {
            const stats = getStatsForLoom(loom);
            const isRunning = loom.status === 'running' || stats.rpm > 0;
            const isOffline = loom.status === 'offline';
            const effColor = stats.efficiency > 95 ? 'text-emerald-600' : stats.efficiency >= 90 ? 'text-amber-600' : 'text-rose-600';
            const effBg = stats.efficiency > 95 ? 'bg-emerald-50 border-emerald-200' : stats.efficiency >= 90 ? 'bg-amber-50 border-amber-200' : 'bg-rose-50 border-rose-200';

            return (
              <div
                key={loom._id || loom.loom_number}
                onClick={() => handleRowClick(loom)}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between space-y-3"
              >
                {/* Header */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className={`text-lg font-bold ${numberFont} text-slate-800`}>{loom.loom_number}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-slate-100 text-slate-600">
                      {stats.shift ? `Shift ${stats.shift}` : 'Shift A'}
                    </span>
                  </div>
                  {/* Status Badge */}
                  <div className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                    isRunning ? 'bg-emerald-100 text-emerald-800' : isOffline ? 'bg-slate-100 text-slate-600' : 'bg-rose-100 text-rose-800'
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${isRunning ? 'bg-emerald-500 animate-pulse' : isOffline ? 'bg-slate-400' : 'bg-rose-500'}`}></span>
                    {isRunning ? 'RUNNING' : isOffline ? 'OFFLINE' : 'STOPPED'}
                  </div>
                </div>

                {/* Speed & Efficiency Box */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Speed / RPM</p>
                    <p className={`text-xl font-bold ${numberFont} text-blue-700 mt-0.5`}>
                      {Math.round(stats.rpm)} <span className="text-xs font-normal text-slate-500">RPM</span>
                    </p>
                  </div>
                  <div className={`p-2.5 rounded-lg border ${effBg}`}>
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Efficiency</p>
                    <p className={`text-xl font-bold ${numberFont} ${effColor} mt-0.5`}>
                      {stats.efficiency.toFixed(1)}%
                    </p>
                  </div>
                </div>

                {/* Production Stats */}
                <div className="grid grid-cols-3 gap-1 bg-slate-50 p-2 rounded-lg text-center border border-slate-100">
                  <div>
                    <p className="text-[9px] font-semibold text-slate-400 uppercase">PPM</p>
                    <p className={`text-xs font-bold ${numberFont} text-slate-700`}>{stats.pickRate}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-semibold text-slate-400 uppercase">Total Picks</p>
                    <p className={`text-xs font-bold ${numberFont} text-purple-700`}>{stats.totalPicks.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-semibold text-slate-400 uppercase">Meters</p>
                    <p className={`text-xs font-bold ${numberFont} text-amber-700`}>{stats.fabricLength}m</p>
                  </div>
                </div>

                {/* STOP METRICS & COMPLEXITY BREAKDOWN */}
                <div className="space-y-1.5 pt-1">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                    <span>Stop Telemetry</span>
                    <span className={`font-mono text-slate-700 font-bold ${numberFont}`}>Total: {stats.totalStops}</span>
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {/* Filling Stops */}
                    <div className="bg-rose-50/70 border border-rose-100 p-1.5 rounded text-center">
                      <p className="text-[9px] font-bold text-rose-800">Filling</p>
                      <p className={`text-xs font-extrabold ${numberFont} text-rose-700`}>{stats.fillingStops}</p>
                      <p className={`text-[9px] ${numberFont} text-rose-600 font-medium`}>{formatDuration(stats.fillingtime)}</p>
                      {stats.fillingcmpx > 0 && (
                        <p className={`text-[8px] ${numberFont} text-rose-500 font-bold`}>⚡ {stats.fillingcmpx}</p>
                      )}
                    </div>
                    {/* Warp Stops */}
                    <div className="bg-purple-50/70 border border-purple-100 p-1.5 rounded text-center">
                      <p className="text-[9px] font-bold text-purple-800">Warp</p>
                      <p className={`text-xs font-extrabold ${numberFont} text-purple-700`}>{stats.warpStops}</p>
                      <p className={`text-[9px] ${numberFont} text-purple-600 font-medium`}>{formatDuration(stats.warptime)}</p>
                      {stats.warpcmpx > 0 && (
                        <p className={`text-[8px] ${numberFont} text-purple-500 font-bold`}>⚡ {stats.warpcmpx}</p>
                      )}
                    </div>
                    {/* Other Stops */}
                    <div className="bg-amber-50/70 border border-amber-100 p-1.5 rounded text-center">
                      <p className="text-[9px] font-bold text-amber-800">Other</p>
                      <p className={`text-xs font-extrabold ${numberFont} text-amber-700`}>{stats.otherStops}</p>
                      <p className={`text-[9px] ${numberFont} text-amber-600 font-medium`}>{formatDuration(stats.othertime)}</p>
                      {stats.othercmpx > 0 && (
                        <p className={`text-[8px] ${numberFont} text-amber-500 font-bold`}>⚡ {stats.othercmpx}</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer Info */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="truncate font-medium max-w-[120px]">📦 {stats.article}</span>
                  <span className="font-semibold text-slate-600">👤 {loom.assigned_weaver || 'Unassigned'}</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* CONTROL ROOM TABLE VIEW */
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 bg-slate-900 text-white text-xs">
                <tr>
                  <th onClick={() => requestSort('loom_number')} className="px-3 py-2.5 text-left font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Machine {getSortIcon('loom_number')}</th>
                  <th onClick={() => requestSort('article')} className="px-3 py-2.5 text-left font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Article {getSortIcon('article')}</th>
                  <th onClick={() => requestSort('pickRate')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Pick (PPM) {getSortIcon('pickRate')}</th>
                  <th onClick={() => requestSort('efficiency')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Efficiency % {getSortIcon('efficiency')}</th>
                  <th onClick={() => requestSort('runTime')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Run Time {getSortIcon('runTime')}</th>
                  <th onClick={() => requestSort('date')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Date {getSortIcon('date')}</th>
                  <th onClick={() => requestSort('shift')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Shift {getSortIcon('shift')}</th>
                  <th onClick={() => requestSort('totalPicks')} className="px-3 py-2.5 text-right font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Total Picks {getSortIcon('totalPicks')}</th>
                  <th onClick={() => requestSort('fabricLength')} className="px-3 py-2.5 text-right font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Fabric Length (m) {getSortIcon('fabricLength')}</th>
                  <th onClick={() => requestSort('totalStops')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Total Stops {getSortIcon('totalStops')}</th>
                  <th onClick={() => requestSort('fillingStops')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Filling (Count / Dur / CMPX) {getSortIcon('fillingStops')}</th>
                  <th onClick={() => requestSort('warpStops')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Warp (Count / Dur / CMPX) {getSortIcon('warpStops')}</th>
                  <th onClick={() => requestSort('otherStops')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Other (Count / Dur / CMPX) {getSortIcon('otherStops')}</th>
                  <th onClick={() => requestSort('starts')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Starts {getSortIcon('starts')}</th>
                  <th onClick={() => requestSort('rpm')} className="px-3 py-2.5 text-center font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Speed (RPM) {getSortIcon('rpm')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredLooms.map(loom => {
                  const stats = getStatsForLoom(loom);
                  const effColor = stats.efficiency > 95 ? 'bg-emerald-100 text-emerald-900' : stats.efficiency >= 90 ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-900';
                  const stopsColor = stats.totalStops <= 2 ? 'bg-emerald-100 text-emerald-900' : stats.totalStops <= 5 ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-900';
                  
                  return (
                    <tr
                      key={loom._id || loom.loom_number}
                      onClick={() => handleRowClick(loom)}
                      className="hover:bg-blue-50 cursor-pointer transition-colors text-xs"
                    >
                      <td className={`px-3 py-2 font-bold ${numberFont} text-slate-800`}>{loom.loom_number}</td>
                      <td className="px-3 py-2 text-slate-700 font-medium">{stats.article}</td>
                      <td className={`px-3 py-2 text-center font-bold ${numberFont}`}>{stats.pickRate}</td>
                      <td className={`px-3 py-2 text-center font-bold ${numberFont} ${effColor}`}>
                        {stats.efficiency.toFixed(1)}%
                      </td>
                      <td className={`px-3 py-2 text-center ${numberFont}`}>{stats.runTime.hours}h {String(stats.runTime.minutes).padStart(2, '0')}m</td>
                      <td className="px-3 py-2 text-center text-slate-600">{stats.date}</td>
                      <td className="px-3 py-2 text-center font-bold text-slate-800">{stats.shift}</td>
                      <td className={`px-3 py-2 text-right font-bold ${numberFont} text-purple-700`}>{stats.totalPicks.toLocaleString()}</td>
                      <td className={`px-3 py-2 text-right font-bold ${numberFont} text-amber-700`}>{stats.fabricLength} m</td>
                      <td className={`px-3 py-2 text-center font-bold ${numberFont} ${stopsColor}`}>
                        {stats.totalStops}
                      </td>
                      {/* Filling details */}
                      <td className={`px-3 py-2 text-center ${numberFont}`}>
                        <span className="font-bold text-rose-700">{stats.fillingStops}</span>
                        {stats.fillingtime > 0 && <span className="text-slate-500 text-[10px] ml-1">({formatDuration(stats.fillingtime)})</span>}
                        {stats.fillingcmpx > 0 && <span className="text-rose-600 text-[10px] ml-1 font-bold">⚡{stats.fillingcmpx}</span>}
                      </td>
                      {/* Warp details */}
                      <td className={`px-3 py-2 text-center ${numberFont}`}>
                        <span className="font-bold text-purple-700">{stats.warpStops}</span>
                        {stats.warptime > 0 && <span className="text-slate-500 text-[10px] ml-1">({formatDuration(stats.warptime)})</span>}
                        {stats.warpcmpx > 0 && <span className="text-purple-600 text-[10px] ml-1 font-bold">⚡{stats.warpcmpx}</span>}
                      </td>
                      {/* Other details */}
                      <td className={`px-3 py-2 text-center ${numberFont}`}>
                        <span className="font-bold text-amber-700">{stats.otherStops}</span>
                        {stats.othertime > 0 && <span className="text-slate-500 text-[10px] ml-1">({formatDuration(stats.othertime)})</span>}
                        {stats.othercmpx > 0 && <span className="text-amber-600 text-[10px] ml-1 font-bold">⚡{stats.othercmpx}</span>}
                      </td>
                      <td className={`px-3 py-2 text-center ${numberFont}`}>{stats.starts}</td>
                      <td className={`px-3 py-2 text-center font-bold ${numberFont} text-blue-700`}>{Math.round(stats.rpm)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Side Drawer */}
      {drawerOpen && (
        <LoomDetailDrawer
          loom={selectedLoom}
          timeline={loomTimeline}
          onClose={() => setDrawerOpen(false)}
        />
      )}
      </div>
      {loomsLoading && (
        <div className="dashboard-loading-overlay" role="status" aria-live="polite">
          <span className="dashboard-loading-spinner" aria-hidden="true" />
          <span>Loading Loom Monitoring data…</span>
        </div>
      )}
    </div>
  );
}

function KPICard({ label, value, color, fontClass = 'font-jetbrains' }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:shadow transition-shadow">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-2xl font-bold ${fontClass}`} style={{ color }}>{value}</p>
    </div>
  );
}

function LoomDetailDrawer({ loom, timeline, onClose }) {
  if (!loom) return null;

  // Process timeline for chart
  const timelineData = timeline || [];
  const last24Hours = timelineData.slice(-288); // Last 24h at 5-min intervals
  
  const runningTime = last24Hours.filter(t => t.status === 'running').length * 5;
  const stoppedTime = last24Hours.filter(t => t.status === 'stopped').length * 5;

  // Group stops
  const stops = [];
  let currentStop = null;
  last24Hours.forEach((log, idx) => {
    if (log.status === 'stopped') {
      if (!currentStop) {
        currentStop = { start: log.timestamp, reason: log.stop_reason, duration: 5 };
      } else {
        currentStop.duration += 5;
      }
    } else if (currentStop) {
      stops.push(currentStop);
      currentStop = null;
    }
  });

  const efficiencyChartOption = {
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: last24Hours.map((_, i) => `${i}`) },
    yAxis: { type: 'value', max: 100 },
    series: [{
      type: 'line',
      data: last24Hours.map(t => t.efficiency || 0),
      smooth: true,
      itemStyle: { color: 'rgb(29, 78, 216)' },
      areaStyle: { color: 'rgba(29, 78, 216, 0.1)' }
    }]
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black bg-opacity-50"></div>
      <div
        className="relative w-full max-w-2xl bg-white shadow-xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white border-b border-slate-200 p-6 flex items-center justify-between">
          <h2 className="text-2xl font-bold" style={{ color: 'rgb(29, 78, 216)' }}>
            {loom.loom_number} Details
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-2xl"
          >
            ×
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Basic Info */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs text-gray-500 mb-1">Status</p>
              <p className={`text-lg font-bold px-3 py-1 rounded inline-block ${getStatusBadge(loom.status)}`}>
                {loom.status.toUpperCase()}
              </p>
            </div>
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs text-gray-500 mb-1">Efficiency</p>
              <p className="text-2xl font-bold font-mono">{Math.round(loom.efficiency)}%</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs text-gray-500 mb-1">RPM</p>
              <p className="text-2xl font-bold font-mono">{Math.round(loom.rpm)}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-4">
              <p className="text-xs text-gray-500 mb-1">Weaver</p>
              <p className="text-lg font-medium">{loom.assigned_weaver_id?.name || 'Unassigned'}</p>
            </div>
          </div>

          {/* 24h Timeline */}
          <div>
            <h3 className="text-lg font-bold mb-3" style={{ color: 'rgb(29, 78, 216)' }}>24-Hour Timeline</h3>
            <div className="bg-slate-50 rounded-lg p-4">
              <div className="flex gap-4 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-green-500 rounded"></div>
                  <span className="text-sm">Running: {runningTime}m</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-red-500 rounded"></div>
                  <span className="text-sm">Stopped: {stoppedTime}m</span>
                </div>
              </div>
              <div className="h-12 flex rounded overflow-hidden">
                {last24Hours.map((log, idx) => (
                  <div
                    key={idx}
                    className="flex-1"
                    style={{
                      backgroundColor: log.status === 'running' ? '#10b981' : log.status === 'stopped' ? '#ef4444' : '#94a3b8'
                    }}
                    title={`${log.status} - ${new Date(log.timestamp).toLocaleTimeString()}`}
                  ></div>
                ))}
              </div>
            </div>
          </div>

          {/* Stop List */}
          <div>
            <h3 className="text-lg font-bold mb-3" style={{ color: 'rgb(29, 78, 216)' }}>Recent Stops</h3>
            <div className="space-y-2">
              {stops.slice(0, 10).map((stop, idx) => (
                <div key={idx} className="bg-red-50 border-l-4 border-red-500 rounded p-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium">{stop.reason || 'Unknown'}</span>
                    <span className="text-xs font-mono">{stop.duration}m</span>
                  </div>
                  <p className="text-xs text-gray-600 mt-1">{new Date(stop.start).toLocaleString()}</p>
                </div>
              ))}
              {stops.length === 0 && (
                <p className="text-sm text-gray-500 text-center py-4">No stops recorded</p>
              )}
            </div>
          </div>

          {/* Efficiency Chart */}
          <div>
            <h3 className="text-lg font-bold mb-3" style={{ color: 'rgb(29, 78, 216)' }}>Efficiency Trend (24h)</h3>
            <ReactEChartsCore echarts={echarts} option={efficiencyChartOption} style={{ height: 200 }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function PowerMonitoring({ data }) {
  const powerData = data.power_data || [];

  const chartOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['Power (kWh)'] },
    xAxis: { type: 'category', data: powerData.map(d => d._id.split(' ')[1] || d._id) },
    yAxis: { type: 'value', name: 'kWh' },
    series: [{
      name: 'Power (kWh)',
      type: 'line',
      data: powerData.map(d => d.total_kwh),
      smooth: true,
      itemStyle: { color: 'rgb(29, 78, 216)' },
      areaStyle: { color: 'rgba(29, 78, 216, 0.1)' }
    }]
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-sm text-gray-500 mb-2">Phase R Voltage</h3>
          <p className="text-3xl font-bold font-mono" style={{ color: '#ef4444' }}>230V</p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-sm text-gray-500 mb-2">Phase Y Voltage</h3>
          <p className="text-3xl font-bold font-mono" style={{ color: '#eab308' }}>228V</p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-sm text-gray-500 mb-2">Phase B Voltage</h3>
          <p className="text-3xl font-bold font-mono" style={{ color: '#3b82f6' }}>232V</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>24-Hour Power Consumption</h3>
        <ReactEChartsCore echarts={echarts} option={chartOption} style={{ height: 400 }} />
      </div>
    </div>
  );
}

function HPlantMonitoring({ data }) {
  const trends = data.trends || [];

  const chartOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['Humidity (%)', 'Temperature (°C)'] },
    xAxis: { type: 'category', data: trends.map((_, i) => `${i}h`) },
    yAxis: [
      { type: 'value', name: 'Humidity (%)', min: 40, max: 80 },
      { type: 'value', name: 'Temperature (°C)', min: 20, max: 35 }
    ],
    series: [
      {
        name: 'Humidity (%)',
        type: 'line',
        data: trends.map(d => d.humidity),
        smooth: true,
        itemStyle: { color: '#3b82f6' }
      },
      {
        name: 'Temperature (°C)',
        type: 'line',
        yAxisIndex: 1,
        data: trends.map(d => d.temperature),
        smooth: true,
        itemStyle: { color: '#ef4444' }
      }
    ]
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-sm text-gray-500 mb-2">Current Humidity</h3>
          <p className="text-4xl font-bold font-mono" style={{ color: 'rgb(29, 78, 216)' }}>
            {trends.length > 0 ? `${Math.round(trends[0].humidity)}%` : 'N/A'}
          </p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-sm text-gray-500 mb-2">Current Temperature</h3>
          <p className="text-4xl font-bold font-mono" style={{ color: '#ef4444' }}>
            {trends.length > 0 ? `${Math.round(trends[0].temperature)}°C` : 'N/A'}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>24-Hour Trends</h3>
        <ReactEChartsCore echarts={echarts} option={chartOption} style={{ height: 400 }} />
      </div>
    </div>
  );
}

function CompressorMonitoring({ data }) {
  const compressors = data.compressors || [];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {compressors.map(comp => (
        <div key={comp._id} className="bg-white rounded-lg border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xl font-bold">{comp.compressor_number}</h3>
            <div className={`px-3 py-1 rounded-full text-sm ${comp.status === 'running' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
              {comp.status.toUpperCase()}
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-gray-500">Pressure:</span>
              <span className="text-2xl font-bold font-mono">{comp.current_pressure} bar</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-500">Runtime:</span>
              <span className="font-mono font-bold">{comp.runtime_hours} hrs</span>
            </div>
            <div className="mt-4 pt-4 border-t">
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className="h-2 rounded-full transition-all" 
                  style={{ 
                    width: `${(comp.current_pressure / comp.target_pressure) * 100}%`,
                    backgroundColor: comp.status === 'running' ? '#10b981' : '#94a3b8'
                  }}
                ></div>
              </div>
              <p className="text-xs text-gray-500 mt-1">Target: {comp.target_pressure} bar</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function Analytics({ data }) {
  const production = Array.isArray(data.production) ? data.production : [];

  const chartOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['Total Picks', 'Avg Efficiency'] },
    xAxis: { type: 'category', data: production.map(d => d._id) },
    yAxis: [
      { type: 'value', name: 'Picks' },
      { type: 'value', name: 'Efficiency (%)', max: 100 }
    ],
    series: [
      {
        name: 'Total Picks',
        type: 'bar',
        data: production.map(d => d.total_picks),
        itemStyle: { color: 'rgb(29, 78, 216)' }
      },
      {
        name: 'Avg Efficiency',
        type: 'line',
        yAxisIndex: 1,
        data: production.map(d => d.avg_efficiency),
        smooth: true,
        itemStyle: { color: '#10b981' }
      }
    ]
  };

  if (production.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-slate-200 p-8 text-center">
        <p className="text-gray-500">No production data available</p>
      </div>
    );
  }

  return (
    <section className="analytics-page space-y-5">
      <div className="analytics-page-intro">
        <div>
          <p className="dashboard-eyebrow">Production / Trends</p>
          <h3 className="text-xl font-bold text-slate-900">7-day production analytics</h3>
          <p className="mt-1 text-sm text-slate-500">Compare daily loom output and operating efficiency.</p>
        </div>
        <span className="analytics-record-count">{production.length} reporting days</span>
      </div>
      <div className="analytics-panel">
        <ReactEChartsCore echarts={echarts} option={chartOption} style={{ height: 420, maxWidth: '100%' }} />
      </div>
    </section>
  );
}

// Helper Components
function StatCard({ label, value, color }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-6">
      <p className="text-xs text-gray-500 mb-2">{label}</p>
      <p className="text-3xl font-bold font-mono" style={{ color }}>{value}</p>
    </div>
  );
}

function MetricRow({ label, value }) {
  return (
    <div className="flex justify-between items-center py-2 border-b border-slate-100 last:border-0">
      <span className="text-gray-500">{label}</span>
      <span className="text-xl font-bold font-mono" style={{ color: 'rgb(29, 78, 216)' }}>{value}</span>
    </div>
  );
}

function ComingSoon({ title }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-8 text-center">
      <h3 className="text-xl font-bold mb-2" style={{ color: 'rgb(29, 78, 216)' }}>{title}</h3>
      <p className="text-gray-600">Feature implementation in progress</p>
    </div>
  );
}

// Helper functions
function getStatusColor(status) {
  const colors = {
    running: '#10b981',
    stopped: '#ef4444',
    offline: '#94a3b8',
    waiting: '#f59e0b',
    maintenance: '#8b5cf6'
  };
  return colors[status] || '#94a3b8';
}

function getStatusBadge(status) {
  const badges = {
    running: 'bg-green-100 text-green-800',
    stopped: 'bg-red-100 text-red-800',
    offline: 'bg-gray-100 text-gray-800',
    waiting: 'bg-yellow-100 text-yellow-800',
    maintenance: 'bg-purple-100 text-purple-800'
  };
  return badges[status] || 'bg-gray-100 text-gray-800';
}

function getSeverityColor(severity) {
  const colors = {
    critical: 'border-red-500 bg-red-50',
    high: 'border-orange-500 bg-orange-50',
    medium: 'border-yellow-500 bg-yellow-50',
    low: 'border-blue-500 bg-blue-50'
  };
  return colors[severity] || 'border-blue-500 bg-blue-50';
}

function WeaverAnalytics() {
  const [filters, setFilters] = React.useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'A',
    weaverId: ''
  });
  const [weavers, setWeavers] = React.useState([]);
  const [data, setData] = React.useState([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    const fetchWeavers = async () => {
      try {
        const response = await axios.get(`${API_URL}/api/transactions/employees`, { withCredentials: true });
        const weaverList = (response.data.employees || []).filter(e => e.type === 'weaver');
        setWeavers(weaverList);
        if (weaverList.length > 0) {
          setFilters(prev => ({ ...prev, weaverId: weaverList[0]._id }));
        }
      } catch (error) {
        console.error('Failed to fetch weavers:', error);
      }
    };
    fetchWeavers();
  }, []);

  React.useEffect(() => {
    if (!filters.weaverId) return;
    
    const fetchAnalytics = async () => {
      setLoading(true);
      try {
        const response = await axios.get(`${API_URL}/api/analytics/weaver-performance`, {
          params: { date: filters.date, shift: filters.shift, weaverId: filters.weaverId },
          withCredentials: true
        });
        setData(response.data.data || []);
      } catch (error) {
        console.error('Failed to fetch weaver analytics:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchAnalytics();
  }, [filters]);

  const selectedWeaver = weavers.find(w => w._id === filters.weaverId);

  const chartOption = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['Efficiency (%)', 'Production (Picks)'] },
    xAxis: { type: 'category', data: data.map(d => d.interval) },
    yAxis: [
      { type: 'value', name: 'Efficiency', max: 100 },
      { type: 'value', name: 'Production' }
    ],
    series: [
      { name: 'Efficiency (%)', type: 'line', data: data.map(d => d.efficiency), itemStyle: { color: '#10b981' } },
      { name: 'Production (Picks)', type: 'bar', yAxisIndex: 1, data: data.map(d => d.production), itemStyle: { color: 'rgb(29, 78, 216)' } }
    ]
  };

  return (
    <section className="analytics-page space-y-5">
      <div className="analytics-page-intro">
        <div>
          <p className="dashboard-eyebrow">Analytics / Workforce</p>
          <h3 className="text-xl font-bold text-slate-900">Weaver performance</h3>
          <p className="mt-1 text-sm text-slate-500">Review shift-level output and efficiency for each weaver.</p>
        </div>
      </div>
      <div className="analytics-panel p-5">
        <div className="analytics-filters grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Date</label>
            <input type="date" value={filters.date} onChange={(e) => setFilters({...filters, date: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Shift</label>
            <select value={filters.shift} onChange={(e) => setFilters({...filters, shift: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm">
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Weaver</label>
            <select value={filters.weaverId} onChange={(e) => setFilters({...filters, weaverId: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm">
              {weavers.map(w => <option key={w._id} value={w._id}>{w.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      {selectedWeaver && (
        <div className="analytics-panel flex items-center gap-3 p-4">
          <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold">{selectedWeaver.name.charAt(0)}</div>
          <div><p className="text-sm text-blue-600 font-medium">Assigned Weaver</p><h3 className="text-xl font-bold text-gray-900">{selectedWeaver.name}</h3></div>
          <div className="ml-auto text-right"><p className="text-xs text-gray-500">Employee ID</p><p className="font-mono font-bold">{selectedWeaver.employee_id}</p></div>
        </div>
      )}

      {loading ? <div className="flex justify-center p-12"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div> : (
        <>
          <div className="analytics-panel p-5">
            <h3 className="text-lg font-bold mb-4 text-slate-900">2-hour interval performance</h3>
            <ReactEChartsCore echarts={echarts} option={chartOption} style={{ height: 350 }} />
          </div>
          <div className="analytics-panel overflow-hidden">
            <div className="overflow-x-auto"><table className="w-full"><thead className="bg-slate-50"><tr><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Time Interval</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Efficiency</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Production (Picks)</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Stops</th></tr></thead><tbody className="divide-y divide-slate-200">{data.map((row, idx) => (<tr key={idx} className="hover:bg-slate-50"><td className="px-6 py-4 font-mono font-medium">{row.interval}</td><td className="px-6 py-4"><span className={`px-2 py-1 rounded text-xs font-bold ${row.efficiency >= 90 ? 'bg-green-100 text-green-800' : row.efficiency >= 80 ? 'bg-orange-100 text-orange-800' : 'bg-red-100 text-red-800'}`}>{row.efficiency}%</span></td><td className="px-6 py-4 font-mono">{row.production.toLocaleString()}</td><td className="px-6 py-4 font-mono">{row.stops}</td></tr>))}</tbody></table></div>
          </div>
        </>
      )}
    </section>
  );
}

export default Dashboard;
