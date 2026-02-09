import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  House, Factory, Lightning, Drop, Wind, ChartBar,
  Package, Users, FileText, Gear, SignOut, Bell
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
import GroupConfigScreen from './GroupConfigScreen';
import MachineMasterScreen from './MachineMasterScreen';
import WeaverAssignmentScreen from './WeaverAssignmentScreen';
import EmployeeManagementScreen from './EmployeeManagementScreen';
import ShiftManagementScreen from './ShiftManagementScreen';
import RolePermissionScreen from './RolePermissionScreen';
import ColorSettingsScreen from './ColorSettingsScreen';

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
    if (!user) {
      fetchUser();
    } else {
      fetchData();
    }
  }, [activeMenu]);

  const fetchUser = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/auth/me`, {
        withCredentials: true
      });
      setUser(response.data);
      fetchData();
    } catch (error) {
      console.error('Failed to fetch user:', error);
      navigate('/login');
    }
  };

  const fetchData = async () => {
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
    { name: 'H-Plant Monitoring', icon: Drop, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Compressor Monitoring', icon: Wind, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Analytics', icon: ChartBar, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'], submenus: ['Production Analytics', 'Long Stop Analysis', 'Group Performance'] },
    { name: 'Order/Beam/Warp', icon: Package, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Transactions', icon: Users, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'], submenus: ['Employee Management', 'Weaver Assignment', 'Attendance'] },
    { name: 'Reports', icon: FileText, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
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
        return <ReportsPage />;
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
  if (loading) return <LoadingSpinner />;
  if (!data.loom_stats) return <p>No data available</p>;

  const { loom_stats, production, alerts, power_consumption } = data;

  const loomChartOption = {
    tooltip: { trigger: 'item' },
    legend: { bottom: 0 },
    series: [{
      type: 'pie',
      radius: ['40%', '70%'],
      avoidLabelOverlap: false,
      itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
      label: { show: false },
      data: [
        { value: loom_stats.running, name: 'Running', itemStyle: { color: '#10b981' } },
        { value: loom_stats.stopped, name: 'Stopped', itemStyle: { color: '#ef4444' } },
        { value: loom_stats.offline, name: 'Offline', itemStyle: { color: '#94a3b8' } }
      ]
    }]
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Looms" value={loom_stats.total} color="rgb(59, 130, 246)" />
        <StatCard label="Running" value={loom_stats.running} color="#10b981" />
        <StatCard label="Stopped" value={loom_stats.stopped} color="#ef4444" />
        <StatCard label="Offline" value={loom_stats.offline} color="#94a3b8" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Loom Status Distribution</h3>
          <ReactEChartsCore echarts={echarts} option={loomChartOption} style={{ height: 300 }} />
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Today's Metrics</h3>
          <div className="space-y-4">
            <MetricRow label="Total Picks" value={(production?.total_picks || 0).toLocaleString()} />
            <MetricRow label="Avg Efficiency" value={`${production?.avg_efficiency || 0}%`} />
            <MetricRow label="Power Consumption" value={`${power_consumption || 0} kWh`} />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <Bell size={20} style={{ color: 'rgb(29, 78, 216)' }} />
          <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Active Alerts</h3>
        </div>
        {alerts && alerts.length > 0 ? (
          <div className="space-y-2">
            {alerts.map((alert, idx) => (
              <div key={idx} className={`p-3 rounded-md border-l-4 ${getSeverityColor(alert.severity)}`}>
                <p className="text-sm font-medium">{alert.message}</p>
                <p className="text-xs text-gray-500 mt-1">{new Date(alert.created_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-sm">No active alerts</p>
        )}
      </div>
    </div>
  );
}

function LoomMonitoring({ data, loading }) {
  const [filters, setFilters] = React.useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'all',
    search: '',
    weaver: 'all'
  });
  const [selectedLoom, setSelectedLoom] = React.useState(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [loomTimeline, setLoomTimeline] = React.useState(null);
  const [autoRefresh, setAutoRefresh] = React.useState(true);

  const looms = data.looms || [];

  // Auto refresh every 5 minutes
  React.useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      window.location.reload();
    }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [autoRefresh]);

  // Filter looms
  const filteredLooms = looms.filter(loom => {
    if (filters.search && !loom.loom_number.toLowerCase().includes(filters.search.toLowerCase())) return false;
    if (filters.weaver !== 'all' && loom.assigned_weaver_id?.name !== filters.weaver) return false;
    return true;
  });

  // Calculate KPIs
  const kpis = {
    avgEfficiency: filteredLooms.length > 0 ? (filteredLooms.reduce((sum, l) => sum + l.efficiency, 0) / filteredLooms.length).toFixed(1) : 0,
    totalRunning: filteredLooms.filter(l => l.status === 'running').length,
    totalPicks: filteredLooms.reduce((sum, l) => sum + (l.current_picks || 0), 0),
    fabricLength: (filteredLooms.reduce((sum, l) => sum + (l.current_picks || 0), 0) / 100).toFixed(2),
    totalStops: filteredLooms.filter(l => l.status === 'stopped').length,
    online: filteredLooms.filter(l => l.status !== 'offline').length,
    offline: filteredLooms.filter(l => l.status === 'offline').length
  };

  const handleRowClick = async (loom) => {
    setSelectedLoom(loom);
    setDrawerOpen(true);
    // Fetch timeline data
    try {
      const response = await axios.get(`${API_URL}/api/looms/${loom._id}/timeline`, { withCredentials: true });
      setLoomTimeline(response.data.timeline);
    } catch (error) {
      console.error('Failed to fetch timeline:', error);
    }
  };

  const exportCSV = () => {
    const headers = ['Loom', 'Status', 'RPM', 'Efficiency', 'Weaver', 'Picks'];
    const rows = filteredLooms.map(l => [
      l.loom_number,
      l.status,
      Math.round(l.rpm),
      Math.round(l.efficiency) + '%',
      l.assigned_weaver_id?.name || 'Unassigned',
      l.current_picks
    ]);
    const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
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

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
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

      {/* Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Loom #</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">RPM</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Efficiency</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Weaver</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Last Stop Reason</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Picks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredLooms.map(loom => {
                const effClass = loom.efficiency > 85 ? 'bg-green-50' : loom.efficiency > 70 ? 'bg-yellow-50' : 'bg-red-50';
                return (
                  <tr
                    key={loom._id}
                    onClick={() => handleRowClick(loom)}
                    className={`cursor-pointer hover:bg-blue-50 ${effClass}`}
                  >
                    <td className="px-4 py-3 font-mono font-bold">{loom.loom_number}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded text-xs ${getStatusBadge(loom.status)}`}>
                        {loom.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">{Math.round(loom.rpm)}</td>
                    <td className="px-4 py-3 font-mono font-bold">{Math.round(loom.efficiency)}%</td>
                    <td className="px-4 py-3 text-sm">{loom.assigned_weaver_id?.name || 'Unassigned'}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">N/A</td>
                    <td className="px-4 py-3 font-mono">{loom.current_picks?.toLocaleString() || 0}</td>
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

export default Dashboard;
