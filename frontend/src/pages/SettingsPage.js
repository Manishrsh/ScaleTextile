import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function SettingsPage() {
  const [activeTab, setActiveTab] = useState('shifts');
  const [settings, setSettings] = useState(null);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        if (activeTab === 'shifts' || activeTab === 'thresholds') {
          const response = await axios.get(`${API_URL}/api/settings`, { withCredentials: true });
          setSettings(response.data.settings);
        } else if (activeTab === 'users') {
          const response = await axios.get(`${API_URL}/api/settings/users`, { withCredentials: true });
          setUsers(response.data.users || []);
        } else if (activeTab === 'roles') {
          const response = await axios.get(`${API_URL}/api/settings/roles`, { withCredentials: true });
          setRoles(response.data.roles || []);
        }
      } catch (error) {
        console.error('Failed to fetch settings:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [activeTab]);

  return (
    <div>
      <div className="flex gap-4 mb-6">
        {['shifts', 'thresholds', 'users', 'roles', 'whatsapp'].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-6 py-2 rounded-md font-medium ${activeTab === tab ? 'text-white' : 'bg-white text-gray-700'}`}
            style={activeTab === tab ? { backgroundColor: 'rgb(29, 78, 216)' } : {}}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: 'rgb(29, 78, 216)' }}></div></div>
      ) : activeTab === 'shifts' ? (
        <ShiftSettings settings={settings} />
      ) : activeTab === 'thresholds' ? (
        <ThresholdSettings settings={settings} />
      ) : activeTab === 'users' ? (
        <UsersSettings users={users} roles={roles} />
      ) : activeTab === 'roles' ? (
        <RolesSettings roles={roles} />
      ) : (
        <WhatsAppSettings settings={settings} />
      )}
    </div>
  );
}

function ShiftSettings({ settings }) {
  if (!settings) return <p>No settings found</p>;

  return (
    <div className="bg-white rounded-lg border border-slate-200 p-6">
      <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Shift Timings</h3>
      <div className="space-y-4">
        {['A', 'B', 'C'].map(shift => (
          <div key={shift} className="grid grid-cols-3 gap-4 items-center">
            <div className="font-medium">Shift {shift}</div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Start Time</label>
              <input
                type="time"
                defaultValue={settings.shift_timings?.[`shift_${shift.toLowerCase()}`]?.start || ''}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">End Time</label>
              <input
                type="time"
                defaultValue={settings.shift_timings?.[`shift_${shift.toLowerCase()}`]?.end || ''}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
          </div>
        ))}
      </div>
      <button
        onClick={() => alert('Save functionality - Coming soon')}
        className="mt-6 px-6 py-2 text-white rounded-md font-medium"
        style={{ backgroundColor: 'rgb(29, 78, 216)' }}
      >
        Save Changes
      </button>
    </div>
  );
}

function ThresholdSettings({ settings }) {
  if (!settings) return <p>No settings found</p>;

  return (
    <div className="bg-white rounded-lg border border-slate-200 p-6">
      <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Alert Thresholds</h3>
      <div className="grid grid-cols-2 gap-6">
        <div>
          <label className="block font-medium mb-2">Humidity Min (%)</label>
          <input
            type="number"
            defaultValue={settings.thresholds?.humidity?.min || 50}
            className="w-full px-4 py-2 border border-gray-300 rounded-md"
          />
        </div>
        <div>
          <label className="block font-medium mb-2">Humidity Max (%)</label>
          <input
            type="number"
            defaultValue={settings.thresholds?.humidity?.max || 70}
            className="w-full px-4 py-2 border border-gray-300 rounded-md"
          />
        </div>
        <div>
          <label className="block font-medium mb-2">Temperature Min (°C)</label>
          <input
            type="number"
            defaultValue={settings.thresholds?.temperature?.min || 20}
            className="w-full px-4 py-2 border border-gray-300 rounded-md"
          />
        </div>
        <div>
          <label className="block font-medium mb-2">Temperature Max (°C)</label>
          <input
            type="number"
            defaultValue={settings.thresholds?.temperature?.max || 30}
            className="w-full px-4 py-2 border border-gray-300 rounded-md"
          />
        </div>
        <div>
          <label className="block font-medium mb-2">Power Imbalance (%)</label>
          <input
            type="number"
            defaultValue={settings.thresholds?.power_imbalance || 10}
            className="w-full px-4 py-2 border border-gray-300 rounded-md"
          />
        </div>
        <div>
          <label className="block font-medium mb-2">Long Stop (minutes)</label>
          <input
            type="number"
            defaultValue={settings.thresholds?.long_stop_minutes || 30}
            className="w-full px-4 py-2 border border-gray-300 rounded-md"
          />
        </div>
      </div>
      <button
        onClick={() => alert('Save functionality - Coming soon')}
        className="mt-6 px-6 py-2 text-white rounded-md font-medium"
        style={{ backgroundColor: 'rgb(29, 78, 216)' }}
      >
        Save Changes
      </button>
    </div>
  );
}

function UsersSettings({ users }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      <table className="w-full">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {users.map((user) => (
            <tr key={user.user_id}>
              <td className="px-6 py-4">{user.name}</td>
              <td className="px-6 py-4 font-mono">{user.email}</td>
              <td className="px-6 py-4">
                <span className="px-3 py-1 rounded-full text-xs bg-blue-100 text-blue-800">
                  {user.role?.name || 'N/A'}
                </span>
              </td>
              <td className="px-6 py-4">
                <span className={`px-3 py-1 rounded-full text-xs ${
                  user.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                }`}>{user.is_active ? 'ACTIVE' : 'INACTIVE'}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RolesSettings({ roles }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {roles.map((role) => (
        <div key={role._id} className="bg-white rounded-lg border border-slate-200 p-6">
          <h4 className="text-lg font-bold mb-2" style={{ color: 'rgb(29, 78, 216)' }}>{role.name}</h4>
          <p className="text-sm text-gray-600 mb-4">{role.description}</p>
          <div className="space-y-2">
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Accessible Menus:</p>
              <div className="flex flex-wrap gap-2">
                {role.permissions?.menus?.map((menu, idx) => (
                  <span key={idx} className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded">
                    {menu}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function WhatsAppSettings({ settings }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-6">
      <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>WhatsApp Notifications</h3>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            defaultChecked={settings?.whatsapp?.enabled}
            className="w-5 h-5"
          />
          <label className="font-medium">Enable WhatsApp Alerts</label>
        </div>
        <div>
          <label className="block font-medium mb-2">Phone Numbers (comma separated)</label>
          <input
            type="text"
            defaultValue={settings?.whatsapp?.phone_numbers?.join(', ') || ''}
            placeholder="+1234567890, +0987654321"
            className="w-full px-4 py-2 border border-gray-300 rounded-md"
          />
        </div>
      </div>
      <button
        onClick={() => alert('Save functionality - Coming soon')}
        className="mt-6 px-6 py-2 text-white rounded-md font-medium"
        style={{ backgroundColor: 'rgb(29, 78, 216)' }}
      >
        Save Changes
      </button>
    </div>
  );
}

export default SettingsPage;
