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
    { name: 'Analytics', icon: ChartBar, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Order/Beam/Warp', icon: Package, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Transactions', icon: Users, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Reports', icon: FileText, roles: ['SaaS Owner', 'Factory Admin', 'Supervisor'] },
    { name: 'Settings', icon: Gear, roles: ['SaaS Owner', 'Factory Admin'] }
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
        return <Analytics data={data} loading={loading} />;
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
