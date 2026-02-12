import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  House, Factory, Lightning, Drop, Wind, ChartBar,
  Package, Users, FileText, Gear, SignOut, Bell,
  Target, Warning, AcornIcon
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
import GroupConfigScreen from './GroupConfigScreen';
import MachineMasterScreen from './MachineMasterScreen';
import WeaverAssignmentScreen from './WeaverAssignmentScreen';
import EmployeeManagementScreen from './EmployeeManagementScreen';
import ShiftManagementScreen from './ShiftManagementScreen';
import RolePermissionScreen from './RolePermissionScreen';
import ColorSettingsScreen from './ColorSettingsScreen';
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

const API_URL = process.env.REACT_APP_BACKEND_URL;

function Dashboard({ user: initialUser }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(initialUser);
  const [activeMenu, setActiveMenu] = useState('Dashboard');
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const response = await axios.get(`${API_URL}/api/auth/me`, {
          withCredentials: true
        });
        setUser(response.data);
        await fetchData(response.data);
      } catch (error) {
        console.error('Failed to fetch user:', error);
        navigate('/login');
      }
    };

    const fetchData = async (userData = user) => {
      setLoading(true);
      try {
        let endpoint = '';
        switch(activeMenu) {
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
            return;
        }
        
        const response = await axios.get(`${API_URL}${endpoint}`, {
          withCredentials: true
        });
        setData(response.data);
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setLoading(false);
      }
    };

    if (!user) {
      fetchUser();
    } else {
      fetchData();
    }
  }, [activeMenu, user, navigate]);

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

  const menuItems = [
    { name: 'Dashboard', icon: House, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor', 'Weaver'] },
    { name: 'Loom Monitoring', icon: Factory, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor', 'Weaver'] },
    { name: 'Power Monitoring', icon: Lightning, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Long Stop Monitoring', icon: Warning, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'H-Plant Monitoring', icon: Drop, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Compressor Monitoring', icon: Wind, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Analytics', icon: ChartBar, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'], submenus: ['Production Analytics', 'Long Stop Analysis', 'Group Performance', 'Weaver Analytics'] },
    { name: 'Order/Beam/Warp', icon: Package, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Transactions', icon: Users, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'], submenus: ['Employee Management', 'Weaver Assignment', 'Attendance'] },
    { name: 'Reports', icon: FileText, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'], submenus: ['Production Monitoring Report', 'Weaver Efficiency Report', 'Shift Production Report', 'Machine Performance Report'] },
    { name: 'Settings', icon: Gear, roles: ['SaaS Owner', 'Factory Admin'], submenus: ['Shift Management', 'Group Configuration', 'Machine Master', 'Role Permissions', 'Color Settings'] }
  ];

  const userRole = user?.role?.name;
  const allowedMenus = menuItems.filter(item => item.roles.includes(userRole));

  const renderContent = () => {
    switch(activeMenu) {
      case 'Dashboard':
        return <DashboardOverview data={data} loading={loading} />;
      case 'Loom Monitoring':
        return <LoomMonitoring data={data} loading={loading} />;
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
      case 'Attendance':
        return <TransactionsPage />;
      case 'Employee Management':
        return <EmployeeManagementScreen />;
      case 'Weaver Assignment':
        return <WeaverAssignmentScreen />;
      case 'Reports':
      case 'Production Monitoring Report':
        return <ProductionMonitoringReport data={data} loading={loading} />;
      case 'Weaver Efficiency Report':
        return <WeaverEfficiencyReport data={data} loading={loading} />;
      case 'Shift Production Report':
        return <ShiftProductionReport data={data} loading={loading} />;
      case 'Machine Performance Report':
        return <MachinePerformanceReport data={data} loading={loading} />;
      case 'Settings':
        return <SettingsPage />;
      case 'Shift Management':
        return <ShiftManagementScreen />;
      case 'Group Configuration':
        return <GroupConfigScreen />;
      case 'Machine Master':
        return <MachineMasterScreen />;
      case 'Role Permissions':
        return <RolePermissionScreen />;
      case 'Color Settings':
        return <ColorSettingsScreen />;
      default:
        return <ComingSoon title={activeMenu} />;
    }
  };

  return (
    <div className="flex h-screen bg-[#f3f8fe]">
      {/* Sidebar */}
      <div className="w-64 bg-white border-r border-slate-200 flex flex-col">
        <div className="p-6 border-b border-slate-200">
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(29, 78, 216)' }}>
            TEXTILE SAAS
          </h1>
          <p className="text-xs text-gray-500 mt-1">Factory Monitoring System</p>
        </div>

        <nav className="flex-1 overflow-y-auto p-4">
          <ul className="space-y-1">
            {allowedMenus.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.name}>
                  <button
                    onClick={() => setActiveMenu(item.name)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-md transition-colors ${
                      activeMenu === item.name
                        ? 'text-white'
                        : 'text-gray-700 hover:bg-slate-100'
                    }`}
                    style={activeMenu === item.name ? { backgroundColor: 'rgb(29, 78, 216)' } : {}}
                    data-testid={`menu-${item.name.toLowerCase().replace(/[\/\s]/g, '-')}`}
                  >
                    <Icon size={20} />
                    <span className="text-sm font-medium">{item.name}</span>
                  </button>
                  {/* Submenus */}
                  {item.submenus && (activeMenu === item.name || item.submenus.includes(activeMenu)) && (
                    <ul className="ml-8 mt-1 space-y-1">
                      {item.submenus.map(submenu => (
                        <li key={submenu}>
                          <button
                            onClick={() => setActiveMenu(submenu)}
                            className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                              activeMenu === submenu
                                ? 'bg-blue-100 text-blue-800 font-medium'
                                : 'text-gray-600 hover:bg-slate-100'
                            }`}
                          >
                            {submenu}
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

        <div className="p-4 border-t border-slate-200">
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
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        <div className="p-6">
          <div className="mb-6">
            <h2 className="text-3xl font-bold tracking-tight" style={{ color: 'rgb(29, 78, 216)' }}>
              {activeMenu.toUpperCase()}
            </h2>
          </div>

          {renderContent()}
        </div>
      </div>
    </div>
  );
}

// Component implementations continue in next message due to length

function DashboardOverview({ data, loading }) {
  const navigate = useNavigate();

  if (loading) return <LoadingSpinner />;

  // Extract data with defaults
  const totalFabric = data.totalFabricProduced || 12450;
  const avgEfficiency = data.avgEfficiency || 82.5;
  const totalStops = data.totalStops || 24;
  const worstGroup = data.worstGroup || 'Group C';
  const totalPower = data.totalFactorykWh || 3250;
  const activeLongStops = data.alertsSummary?.longStops || 5;
  const offlineLooms = data.alertsSummary?.loomOffline || 2;
  const powerAlerts = data.alertsSummary?.powerAlerts || 1;
  const totalAlerts = activeLongStops + offlineLooms + powerAlerts;

  const loomGroupData = data.loomGroupProduction || [];
  const powerData = data.powerData || [];
  const articleData = data.articleInsights || [];
  const weaverData = data.weaverInsights || [];
  const hourlyData = data.hourlyEfficiency || [];
  const longStopsData = data.topLongStops || [];

  return (
    <div className="space-y-6 pb-6">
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
        {/* Left: Bar + Line Mixed Chart */}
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

function getProductionEfficiencyChart(data) {
  const groupNames = data.map(d => d.group || 'Unknown');
  const fabricLengths = data.map(d => d.fabricLength || 0);
  const efficiencies = data.map(d => d.efficiency || 0);

  return {
    tooltip: { trigger: 'axis' },
    legend: { data: ['Production (m)', 'Efficiency (%)'], bottom: 0 },
    xAxis: {
      type: 'category',
      data: groupNames,
      axisLabel: { interval: 0, rotate: 0 }
    },
    yAxis: [
      { type: 'value', name: 'Fabric (m)', position: 'left' },
      { type: 'value', name: 'Efficiency (%)', position: 'right', max: 100 }
    ],
    series: [
      {
        name: 'Production (m)',
        type: 'bar',
        data: fabricLengths,
        itemStyle: { color: 'rgb(29, 78, 216)' },
        yAxisIndex: 0
      },
      {
        name: 'Efficiency (%)',
        type: 'line',
        data: efficiencies,
        smooth: true,
        itemStyle: { color: '#10b981' },
        yAxisIndex: 1
      }
    ],
    grid: { left: '3%', right: '8%', top: '10%', bottom: '15%', containLabel: true }
  };
}

function getEfficiencyGaugeChart(efficiency) {
  return {
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'gauge',
        radius: '85%',
        center: ['50%', '50%'],
        min: 0,
        max: 100,
        splitNumber: 5,
        axisLine: {
          lineStyle: {
            width: 10,
            color: [
              [0.3, '#ef4444'],
              [0.7, '#f59e0b'],
              [1, '#10b981']
            ]
          }
        },
        pointer: {
          itemStyle: {
            color: 'auto'
          }
        },
        axisTick: {
          distance: -10,
          length: 8,
          lineStyle: {
            color: '#fff',
            width: 2
          }
        },
        splitLine: {
          distance: -10,
          length: 10,
          lineStyle: {
            color: '#fff',
            width: 4
          }
        },
        axisLabel: {
          color: 'rgb(79, 90, 102)',
          distance: 5,
          fontSize: 10
        },
        detail: {
          valueAnimation: true,
          formatter: '{value}%',
          color: 'rgb(29, 78, 216)',
          fontSize: 24,
          fontWeight: 'bold'
        },
        data: [{ value: efficiency, name: 'Efficiency' }]
      }
    ]
  };
}

function getLoomGroupChartOption(data) {
  return {
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: data.map(d => d.group || 'Unknown'),
      axisLabel: { interval: 0, rotate: 45 }
    },
    yAxis: { type: 'value', name: 'Fabric Length (m)' },
    series: [{
      type: 'bar',
      data: data.map(d => d.fabricLength || 0),
      itemStyle: { color: 'rgb(29, 78, 216)' },
      emphasis: { itemStyle: { color: 'rgb(59, 130, 246)' } }
    }],
    grid: { left: '3%', right: '3%', top: '10%', bottom: '15%', containLabel: true }
  };
}

function getDailyProductionChartOption(data) {
  const dates = data.length > 0 ? data.map(d => d.date || '') : [];
  const values = data.length > 0 ? data.map(d => d.fabricLength || 0) : [];

  return {
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: dates,
      axisLabel: { interval: Math.floor(dates.length / 7) || 0 }
    },
    yAxis: { type: 'value', name: 'Fabric (m)' },
    series: [{
      type: 'line',
      data: values,
      smooth: true,
      itemStyle: { color: 'rgb(29, 78, 216)' },
      areaStyle: { color: 'rgba(29, 78, 216, 0.2)' }
    }],
    grid: { left: '3%', right: '3%', top: '10%', bottom: '10%', containLabel: true }
  };
}

function getEnergyTrendChartOption(data) {
  const dates = data.length > 0 ? data.map(d => d.date || '') : [];
  const values = data.length > 0 ? data.map(d => d.kWh || 0) : [];

  return {
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: dates,
      axisLabel: { interval: Math.floor(dates.length / 7) || 0 }
    },
    yAxis: { type: 'value', name: 'kWh' },
    series: [{
      type: 'line',
      data: values,
      smooth: true,
      itemStyle: { color: '#f59e0b' },
      areaStyle: { color: 'rgba(245, 158, 11, 0.2)' }
    }],
    grid: { left: '3%', right: '3%', top: '10%', bottom: '10%', containLabel: true }
  };
}

function getArticleChartOption(data) {
  const topArticles = data.slice(0, 8);

  return {
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'value',
      name: 'Fabric Produced (m)'
    },
    yAxis: {
      type: 'category',
      data: topArticles.map(d => d.article || 'Unknown'),
      axisLabel: { width: 100, truncate: true }
    },
    series: [{
      type: 'bar',
      data: topArticles.map(d => d.fabricLength || 0),
      itemStyle: { color: '#10b981' },
      emphasis: { itemStyle: { color: '#059669' } }
    }],
    grid: { left: '10%', right: '3%', top: '3%', bottom: '3%', containLabel: true }
  };
}

function getWeaverChartOption(data) {
  const topWeavers = data.slice(0, 10);

  return {
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: topWeavers.map(d => d.weaver || 'Unknown'),
      axisLabel: { interval: 0, rotate: 45 }
    },
    yAxis: { type: 'value', name: 'Efficiency (%)', max: 100 },
    series: [{
      type: 'bar',
      data: topWeavers.map(d => d.efficiency || 0),
      itemStyle: { color: '#8b5cf6' },
      emphasis: { itemStyle: { color: '#7c3aed' } }
    }],
    grid: { left: '3%', right: '3%', top: '10%', bottom: '15%', containLabel: true }
  };
}

function getHourlyEfficiencyChartOption(data) {
  const hours = data.length > 0 ? data.map((_, i) => `${i}:00`) : [];
  const values = data.length > 0 ? data.map(d => d.efficiency || 0) : [];

  return {
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: hours
    },
    yAxis: { type: 'value', name: 'Efficiency (%)', max: 100 },
    series: [{
      type: 'line',
      data: values,
      smooth: true,
      itemStyle: { color: 'rgb(29, 78, 216)' },
      areaStyle: { color: 'rgba(29, 78, 216, 0.3)' },
      emphasis: { focus: 'series' }
    }],
    grid: { left: '3%', right: '3%', top: '10%', bottom: '10%', containLabel: true }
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

function LoomMonitoring({ data, loading }) {
  const [filters, setFilters] = React.useState({
    date: new Date().toISOString().split('T')[0],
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
  const [loomGroups, setLoomGroups] = React.useState([]);
  const [groupsLoading, setGroupsLoading] = React.useState(false);
  const [sortConfig, setSortConfig] = React.useState({ key: 'loom_number', direction: 'asc' });
  const [shiftSettings, setShiftSettings] = React.useState(null);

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

  const handleApplyFilters = () => {
    setAppliedFilters(filters);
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

  const looms = data.looms || [];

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
      window.location.reload();
    }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [autoRefresh]);

  // Fetch detailed stats for looms
  React.useEffect(() => {
    const fetchLoomStats = async () => {
      if (looms.length === 0) return;
      setStatsLoading(true);
      const stats = {};
      
      for (const loom of looms) {
        try {
          const response = await axios.get(`${API_URL}/api/looms/${loom._id}/timeline?date=${appliedFilters.date}`, { withCredentials: true });
          const timeline = response.data.timeline || [];
          stats[loom._id] = calculateLoomStats(timeline, loom);
        } catch (error) {
          console.error(`Failed to fetch stats for ${loom.loom_number}:`, error);
          stats[loom._id] = getDefaultStats(appliedFilters.date);
        }
      }
      setLoomStats(stats);
      setStatsLoading(false);
    };

    fetchLoomStats();
  }, [looms, appliedFilters, shiftSettings, getShiftFromTime]);

  // Calculate comprehensive statistics from timeline
  const calculateLoomStats = (timeline, loom) => {
    const last24h = timeline.slice(-288) || []; // Last 24h
    
    if (last24h.length === 0) {
      return getDefaultStats(appliedFilters.date);
    }

    // Calculate run time
    const runningLogs = last24h.filter(t => t.status === 'running');
    const runTimeMinutes = runningLogs.length * 5; // Each log is 5 minutes
    const runTimeHours = Math.floor(runTimeMinutes / 60);
    const runTimeMin = runTimeMinutes % 60;

    // Calculate pick rate (picks per minute)
    const totalPicksInTimeline = last24h.reduce((sum, t) => sum + (t.picks || 0), 0);
    const pickRate = runningLogs.length > 0 ? (totalPicksInTimeline / (runningLogs.length * 5)).toFixed(1) : 0;

    // Calculate stops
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

    // Fabric length (assume typical calculation: picks / picks_per_meter, e.g., 170 picks = 1 meter)
    const fabricLength = (totalPicksInTimeline / 170).toFixed(1);

    // Get shift from logs
    const recentLog = last24h[last24h.length - 1];
    const shift = recentLog ? getShiftFromTime(recentLog.timestamp) : getShiftFromTime(new Date());

    // Calculate starts (transitions from stopped/waiting to running)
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
      date: appliedFilters.date,
      shift,
      totalPicks: loom.current_picks || 0,
      fabricLength: parseFloat(fabricLength),
      totalStops,
      warpStops,
      fillingStops,
      otherStops,
      starts,
      rpm: loom.rpm || 0
    };
  };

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
    fillingStops: 0,
    otherStops: 0,
    starts: 0,
    rpm: 0
  });

  // Filter looms
  const filteredLooms = looms.filter(loom => {
    if (appliedFilters.search && !loom.loom_number.toLowerCase().includes(appliedFilters.search.toLowerCase())) return false;
    if (appliedFilters.weaver !== 'all' && loom.assigned_weaver_id?.name !== appliedFilters.weaver) return false;
    if (appliedFilters.loomGroup !== 'all') {
      const selectedGroup = loomGroups.find(g => g._id === appliedFilters.loomGroup);
      if (!selectedGroup) return false;
      if (!selectedGroup.looms?.some(l => l._id === loom._id)) return false;
    }
    if (appliedFilters.shift !== 'all') {
      const stats = loomStats[loom._id];
      if (!stats || stats.shift !== appliedFilters.shift) {
        return false;
      }
    }
    return true;
  });

  // Sort looms
  if (sortConfig.key) {
    filteredLooms.sort((a, b) => {
      const statsA = loomStats[a._id] || getDefaultStats();
      const statsB = loomStats[b._id] || getDefaultStats();
      
      let aValue, bValue;

      switch (sortConfig.key) {
        case 'loom_number':
          return sortConfig.direction === 'asc' 
            ? a.loom_number.localeCompare(b.loom_number, undefined, { numeric: true })
            : b.loom_number.localeCompare(a.loom_number, undefined, { numeric: true });
        case 'article':
          aValue = a.article_id?.article_code || '';
          bValue = b.article_id?.article_code || '';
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
    avgEfficiency: filteredLooms.length > 0 ? (filteredLooms.reduce((sum, l) => sum + (loomStats[l._id]?.efficiency || l.efficiency || 0), 0) / filteredLooms.length).toFixed(1) : 0,
    totalRunning: filteredLooms.filter(l => l.status === 'running').length,
    totalPicks: filteredLooms.reduce((sum, l) => sum + (loomStats[l._id]?.totalPicks || l.current_picks || 0), 0),
    fabricLength: filteredLooms.reduce((sum, l) => sum + (loomStats[l._id]?.fabricLength || 0), 0).toFixed(1),
    totalStops: filteredLooms.reduce((sum, l) => sum + (loomStats[l._id]?.totalStops || 0), 0),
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
      'Total Picks', 'Fabric Length (m)', 'Total Stops', 'Warp Stops', 'Filling Stops',
      'Other Stops', 'Starts', 'Speed (RPM)'
    ];
    const rows = filteredLooms.map(l => {
      const stats = loomStats[l._id] || getDefaultStats();
      return [
        l.loom_number,
        l.article_id?.article_code || 'N/A',
        stats.pickRate,
        stats.efficiency.toFixed(1),
        `${stats.runTime.hours}h ${stats.runTime.minutes}m`,
        stats.date,
        stats.shift,
        stats.totalPicks,
        stats.fabricLength,
        stats.totalStops,
        stats.warpStops,
        stats.fillingStops,
        stats.otherStops,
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

  if (loading || statsLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Date</label>
            <input
              type="date"
              value={filters.date}
              onChange={(e) => setFilters({...filters, date: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Shift</label>
            <select
              value={filters.shift}
              onChange={(e) => setFilters({...filters, shift: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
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
            <label className="block text-xs font-medium text-gray-500 mb-1">Loom Group</label>
            <select
              value={filters.loomGroup}
              onChange={(e) => setFilters({...filters, loomGroup: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            >
              <option value="all">All Groups</option>
              {loomGroups.map(group => (
                <option key={group._id} value={group._id}>{group.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Search Machine</label>
            <input
              type="text"
              placeholder="Search loom..."
              value={filters.search}
              onChange={(e) => setFilters({...filters, search: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Weaver</label>
            <select
              value={filters.weaver}
              onChange={(e) => setFilters({...filters, weaver: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            >
              <option value="all">All Weavers</option>
              {[...new Set(looms.map(l => l.assigned_weaver_id?.name).filter(Boolean))].map(name => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
          <div>
            <button
              onClick={handleApplyFilters}
              className="w-full px-3 py-2 text-white rounded-md text-sm font-medium"
              style={{ backgroundColor: 'rgb(29, 78, 216)' }}
            >
              Apply
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <KPICard label="Avg Efficiency" value={`${kpis.avgEfficiency}%`} color="#10b981" />
        <KPICard label="Total Running" value={kpis.totalRunning} color="rgb(29, 78, 216)" />
        <KPICard label="Total Picks" value={kpis.totalPicks.toLocaleString()} color="#8b5cf6" />
        <KPICard label="Fabric Length" value={`${kpis.fabricLength}m`} color="#f59e0b" />
        <KPICard label="Total Stops" value={kpis.totalStops} color="#ef4444" />
        <KPICard label="Online/Offline" value={`${kpis.online}/${kpis.offline}`} color="#64748b" />
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="w-4 h-4"
            />
            Auto-refresh (5m)
          </label>
          <span className="text-xs text-gray-500">{filteredLooms.length} machines</span>
        </div>
        <div className="flex gap-2">
          <button
            onClick={exportCSV}
            className="px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700"
          >
            Export CSV
          </button>
          <button
            onClick={exportPDF}
            className="px-4 py-2 bg-red-600 text-white rounded-md text-sm font-medium hover:bg-red-700"
          >
            Export PDF
          </button>
        </div>
      </div>

      {/* Production Control Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 bg-slate-900 text-white">
              <tr>
                <th onClick={() => requestSort('loom_number')} className="px-3 py-2 text-left text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Machine {getSortIcon('loom_number')}</th>
                <th onClick={() => requestSort('article')} className="px-3 py-2 text-left text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Article {getSortIcon('article')}</th>
                <th onClick={() => requestSort('pickRate')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Pick (PPM) {getSortIcon('pickRate')}</th>
                <th onClick={() => requestSort('efficiency')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Efficiency % {getSortIcon('efficiency')}</th>
                <th onClick={() => requestSort('runTime')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Run Time {getSortIcon('runTime')}</th>
                <th onClick={() => requestSort('date')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Date {getSortIcon('date')}</th>
                <th onClick={() => requestSort('shift')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Shift {getSortIcon('shift')}</th>
                <th onClick={() => requestSort('totalPicks')} className="px-3 py-2 text-right text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Total Picks {getSortIcon('totalPicks')}</th>
                <th onClick={() => requestSort('fabricLength')} className="px-3 py-2 text-right text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Fabric Length (m) {getSortIcon('fabricLength')}</th>
                <th onClick={() => requestSort('totalStops')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Total Stops {getSortIcon('totalStops')}</th>
                <th onClick={() => requestSort('warpStops')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Warp Stops {getSortIcon('warpStops')}</th>
                <th onClick={() => requestSort('fillingStops')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Filling Stops {getSortIcon('fillingStops')}</th>
                <th onClick={() => requestSort('otherStops')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Other Stops {getSortIcon('otherStops')}</th>
                <th onClick={() => requestSort('starts')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Starts {getSortIcon('starts')}</th>
                <th onClick={() => requestSort('rpm')} className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-slate-800">Speed (RPM) {getSortIcon('rpm')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredLooms.map(loom => {
                const stats = loomStats[loom._id] || getDefaultStats();
                const effColor = stats.efficiency > 95 ? 'bg-green-100' : stats.efficiency >= 90 ? 'bg-orange-100' : 'bg-red-100';
                const stopsColor = stats.totalStops <= 2 ? 'bg-green-100' : stats.totalStops <= 5 ? 'bg-orange-100' : 'bg-red-100';
                
                return (
                  <tr
                    key={loom._id}
                    onClick={() => handleRowClick(loom)}
                    className="hover:bg-blue-50 cursor-pointer transition-colors"
                  >
                    <td className="px-3 py-2 font-mono font-bold text-sm">{loom.loom_number}</td>
                    <td className="px-3 py-2 text-sm">{loom.article_id?.article_code || 'N/A'}</td>
                    <td className="px-3 py-2 text-center font-mono text-sm font-bold">{stats.pickRate}</td>
                    <td className={`px-3 py-2 text-center font-mono font-bold text-sm ${effColor}`}>
                      {stats.efficiency.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2 text-center font-mono text-sm">{stats.runTime.hours}h {String(stats.runTime.minutes).padStart(2, '0')}m</td>
                    <td className="px-3 py-2 text-center text-sm">{stats.date}</td>
                    <td className="px-3 py-2 text-center font-bold text-sm">{stats.shift}</td>
                    <td className="px-3 py-2 text-right font-mono text-sm">{stats.totalPicks.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right font-mono text-sm">{stats.fabricLength} m</td>
                    <td className={`px-3 py-2 text-center font-mono font-bold text-sm ${stopsColor}`}>
                      {stats.totalStops}
                    </td>
                    <td className="px-3 py-2 text-center font-mono text-sm">{stats.warpStops}</td>
                    <td className="px-3 py-2 text-center font-mono text-sm">{stats.fillingStops}</td>
                    <td className="px-3 py-2 text-center font-mono text-sm">{stats.otherStops}</td>
                    <td className="px-3 py-2 text-center font-mono text-sm">{stats.starts}</td>
                    <td className="px-3 py-2 text-center font-mono text-sm">{Math.round(stats.rpm)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Side Drawer */}
      {drawerOpen && (
        <LoomDetailDrawer
          loom={selectedLoom}
          timeline={loomTimeline}
          onClose={() => setDrawerOpen(false)}
        />
      )}
    </div>
  );
}

function KPICard({ label, value, color }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-4">
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className="text-2xl font-bold font-mono" style={{ color }}>{value}</p>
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

function PowerMonitoring({ data, loading }) {
  if (loading) return <LoadingSpinner />;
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

function HPlantMonitoring({ data, loading }) {
  if (loading) return <LoadingSpinner />;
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

function CompressorMonitoring({ data, loading }) {
  if (loading) return <LoadingSpinner />;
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

function Analytics({ data, loading }) {
  if (loading) return <LoadingSpinner />;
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
    <div className="bg-white rounded-lg border border-slate-200 p-6">
      <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>7-Day Production Analytics</h3>
      <ReactEChartsCore echarts={echarts} option={chartOption} style={{ height: 500 }} />
    </div>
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

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: 'rgb(29, 78, 216)' }}></div>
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
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold">{selectedWeaver.name.charAt(0)}</div>
          <div><p className="text-sm text-blue-600 font-medium">Assigned Weaver</p><h3 className="text-xl font-bold text-gray-900">{selectedWeaver.name}</h3></div>
          <div className="ml-auto text-right"><p className="text-xs text-gray-500">Employee ID</p><p className="font-mono font-bold">{selectedWeaver.employee_id}</p></div>
        </div>
      )}

      {loading ? <div className="flex justify-center p-12"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div> : (
        <>
          <div className="bg-white rounded-lg border border-slate-200 p-6">
            <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>2-Hour Interval Performance</h3>
            <ReactEChartsCore echarts={echarts} option={chartOption} style={{ height: 350 }} />
          </div>
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
            <table className="w-full"><thead className="bg-slate-50"><tr><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Time Interval</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Efficiency</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Production (Picks)</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Stops</th></tr></thead><tbody className="divide-y divide-slate-200">{data.map((row, idx) => (<tr key={idx} className="hover:bg-slate-50"><td className="px-6 py-4 font-mono font-medium">{row.interval}</td><td className="px-6 py-4"><span className={`px-2 py-1 rounded text-xs font-bold ${row.efficiency >= 90 ? 'bg-green-100 text-green-800' : row.efficiency >= 80 ? 'bg-orange-100 text-orange-800' : 'bg-red-100 text-red-800'}`}>{row.efficiency}%</span></td><td className="px-6 py-4 font-mono">{row.production.toLocaleString()}</td><td className="px-6 py-4 font-mono">{row.stops}</td></tr>))}</tbody></table>
          </div>
        </>
      )}
    </div>
  );
}

export default Dashboard;
