import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  House, Factory, Lightning, Droplet, Wind, ChartBar,
  Package, Users, FileText, Gear, SignOut, List, BellRinging
} from '@phosphor-icons/react';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function Dashboard({ user: initialUser }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(initialUser);
  const [activeMenu, setActiveMenu] = useState('Dashboard');
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      fetchUser();
    } else {
      fetchDashboardData();
    }
  }, []);

  const fetchUser = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/auth/me`, {
        withCredentials: true
      });
      setUser(response.data);
      fetchDashboardData();
    } catch (error) {
      console.error('Failed to fetch user:', error);
      navigate('/login');
    }
  };

  const fetchDashboardData = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/dashboard/overview`, {
        withCredentials: true
      });
      setDashboardData(response.data);
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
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
    { name: 'H-Plant Monitoring', icon: Droplet, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Compressor Monitoring', icon: Wind, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Analytics', icon: ChartBar, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Order/Beam/Warp', icon: Package, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Transactions', icon: Users, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Reports', icon: FileText, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Settings', icon: Gear, roles: ['SaaS Owner', 'Factory Admin'] }
  ];

  const userRole = user?.role?.name;
  const allowedMenus = menuItems.filter(item => item.roles.includes(userRole));

  return (
    <div className="flex h-screen bg-[#f3f8fe]">
      {/* Sidebar */}
      <div className="w-64 bg-white border-r border-slate-200 flex flex-col">
        <div className="p-6 border-b border-slate-200">
          <h1 className="text-2xl font-bold text-[#2563eb] tracking-tight" style={{ fontFamily: 'Barlow Condensed, sans-serif' }}>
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
                        ? 'bg-[#2563eb] text-white'
                        : 'text-gray-700 hover:bg-slate-100'
                    }`}
                    data-testid={`menu-${item.name.toLowerCase().replace(/[\/\s]/g, '-')}`}
                  >
                    <Icon size={20} />
                    <span className="text-sm font-medium">{item.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-[#2563eb] flex items-center justify-center text-white font-bold">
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
            <h2 className="text-3xl font-bold text-gray-900 tracking-tight" style={{ fontFamily: 'Barlow Condensed, sans-serif' }}>
              {activeMenu.toUpperCase()}
            </h2>
          </div>

          {activeMenu === 'Dashboard' && (
            <DashboardOverview data={dashboardData} loading={loading} />
          )}

          {activeMenu !== 'Dashboard' && (
            <div className="bg-white rounded-lg border border-slate-200 p-8 text-center">
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <List size={32} className="text-gray-400" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2" style={{ fontFamily: 'Barlow Condensed, sans-serif' }}>
                {activeMenu}
              </h3>
              <p className="text-gray-600">
                This section is under development. All APIs and features are ready on the backend.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DashboardOverview({ data, loading }) {
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#2563eb]"></div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white rounded-lg border border-slate-200 p-8 text-center">
        <p className="text-gray-600">No data available. Please configure your factory settings.</p>
      </div>
    );
  }

  const { loom_stats, production, alerts, power_consumption } = data;

  return (
    <div className="space-y-6">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Looms"
          value={loom_stats?.total || 0}
          icon={Factory}
          color="bg-blue-500"
        />
        <StatCard
          label="Running"
          value={loom_stats?.running || 0}
          icon={Factory}
          color="bg-green-500"
        />
        <StatCard
          label="Stopped"
          value={loom_stats?.stopped || 0}
          icon={Factory}
          color="bg-red-500"
        />
        <StatCard
          label="Offline"
          value={loom_stats?.offline || 0}
          icon={Factory}
          color="bg-gray-500"
        />
      </div>

      {/* Production & Power */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-widest mb-4">
            Today's Production
          </h3>
          <div className="space-y-3">
            <div>
              <p className="text-xs text-gray-500 mb-1">Total Picks</p>
              <p className="text-3xl font-bold" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                {(production?.total_picks || 0).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-1">Avg Efficiency</p>
              <p className="text-2xl font-bold" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                {production?.avg_efficiency || 0}%
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-widest mb-4">
            Power Consumption
          </h3>
          <div>
            <p className="text-xs text-gray-500 mb-1">Total Today (kWh)</p>
            <p className="text-3xl font-bold text-[#2563eb]" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
              {power_consumption || 0}
            </p>
          </div>
        </div>
      </div>

      {/* Alerts */}
      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <BellRinging size={20} className="text-[#2563eb]" />
          <h3 className="text-sm font-medium text-gray-500 uppercase tracking-widest">
            Active Alerts
          </h3>
        </div>
        {alerts && alerts.length > 0 ? (
          <div className="space-y-2">
            {alerts.slice(0, 5).map((alert, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-md border-l-4 ${
                  alert.severity === 'critical' ? 'border-red-500 bg-red-50' :
                  alert.severity === 'high' ? 'border-orange-500 bg-orange-50' :
                  alert.severity === 'medium' ? 'border-yellow-500 bg-yellow-50' :
                  'border-blue-500 bg-blue-50'
                }`}
              >
                <p className="text-sm font-medium text-gray-900">{alert.message}</p>
                <p className="text-xs text-gray-500 mt-1">
                  {alert.loom && `Loom: ${alert.loom}`} | {new Date(alert.created_at).toLocaleString()}
                </p>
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

function StatCard({ label, value, icon: Icon, color }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-gray-500 uppercase tracking-widest">{label}</p>
          <p className="text-3xl font-bold mt-2" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
            {value}
          </p>
        </div>
        <div className={`w-12 h-12 rounded-lg ${color} flex items-center justify-center`}>
          <Icon size={24} className="text-white" />
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
