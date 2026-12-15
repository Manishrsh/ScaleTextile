import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Pencil, Trash, Check, X, Plus, UserPlus, Clock, SlidersHorizontal, WhatsappLogo, ShieldCheck } from '@phosphor-icons/react';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function SettingsPage({ activeTab }) {
  const [settings, setSettings] = useState(null);
  const [users, setUsers] = useState([]);
  const [userPage, setUserPage] = useState(1);
  const [userPagination, setUserPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 0 });
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role_id: '' });
  const [createError, setCreateError] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [showCreateRole, setShowCreateRole] = useState(false);
  const [newRole, setNewRole] = useState({ name: '', description: '' });
  const [roleError, setRoleError] = useState('');
  const [creatingRole, setCreatingRole] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        if (activeTab === 'shifts' || activeTab === 'thresholds' || activeTab === 'whatsapp') {
          const response = await axios.get(`${API_URL}/api/settings`, { withCredentials: true });
          setSettings(response.data.settings);
        } else if (activeTab === 'users') {
          const requests = [
            axios.get(`${API_URL}/api/settings/users`, {
              params: { page: userPage, limit: userPagination.limit },
              withCredentials: true
            }),
          ];
          if (userPage === 1) {
            requests.push(axios.get(`${API_URL}/api/settings/roles`, { withCredentials: true }));
          }
          const [usersResponse, rolesResponse] = await Promise.all(requests);
          setUsers(usersResponse.data.users || []);
          setUserPagination(usersResponse.data.pagination || { page: userPage, limit: 50, total: 0, totalPages: 0 });
          if (rolesResponse) setRoles(rolesResponse.data.roles || []);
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
  }, [activeTab, userPage, userPagination.limit]);

  const handleCreateUser = async (event) => {
    event.preventDefault();
    setCreateError('');
    setCreatingUser(true);

    try {
      const response = await axios.post(`${API_URL}/api/settings/users`, newUser, {
        withCredentials: true
      });
      setUserPagination((current) => {
        const total = current.total + 1;
        return { ...current, total, totalPages: Math.ceil(total / current.limit) };
      });
      if (userPage !== 1) {
        setUserPage(1);
      } else {
        setUsers((currentUsers) => [...currentUsers, response.data.user]
          .sort((left, right) => left.user_id.localeCompare(right.user_id))
          .slice(0, userPagination.limit));
      }
      setNewUser({ name: '', email: '', password: '', role_id: '' });
      setShowCreateUser(false);
    } catch (error) {
      setCreateError(error.response?.data?.error || 'Unable to create the user.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleCreateRole = async (event) => {
    event.preventDefault();
    setRoleError('');
    setCreatingRole(true);

    try {
      const response = await axios.post(`${API_URL}/api/settings/roles`, {
        name: newRole.name,
        description: newRole.description
      }, {
        withCredentials: true
      });
      setRoles((currentRoles) => [...currentRoles, response.data.role]);
      setNewRole({ name: '', description: '' });
      setShowCreateRole(false);
    } catch (error) {
      setRoleError(error.response?.data?.error || 'Unable to create the role.');
    } finally {
      setCreatingRole(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {loading ? (
        <div className="flex items-center justify-center p-16">
          <div className="animate-spin rounded-full h-10 w-10 border-3 border-blue-600 border-t-transparent"></div>
        </div>
      ) : activeTab === 'shifts' ? (
        <ShiftSettings settings={settings} onUpdateSettings={setSettings} />
      ) : activeTab === 'thresholds' ? (
        <ThresholdSettings settings={settings} onUpdateSettings={setSettings} />
      ) : activeTab === 'users' ? (
        <UsersSettings
          users={users}
          pagination={userPagination}
          onPageChange={setUserPage}
          roles={roles}
          setRoles={setRoles}
          showCreateUser={showCreateUser}
          setShowCreateUser={setShowCreateUser}
          newUser={newUser}
          setNewUser={setNewUser}
          createError={createError}
          creatingUser={creatingUser}
          onCreateUser={handleCreateUser}
        />
      ) : activeTab === 'roles' ? (
        <RolesSettings
          roles={roles}
          setRoles={setRoles}
          showCreateRole={showCreateRole}
          setShowCreateRole={setShowCreateRole}
          newRole={newRole}
          setNewRole={setNewRole}
          roleError={roleError}
          creatingRole={creatingRole}
          onCreateRole={handleCreateRole}
        />
      ) : (
        <WhatsAppSettings settings={settings} onUpdateSettings={setSettings} />
      )}
    </div>
  );
}

function ShiftSettings({ settings, onUpdateSettings }) {
  const [shiftTimings, setShiftTimings] = useState({
    shift_a: { start: '06:00', end: '14:00' },
    shift_b: { start: '14:00', end: '22:00' },
    shift_c: { start: '22:00', end: '06:00' }
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    if (settings?.shift_timings) {
      setShiftTimings(prev => ({
        ...prev,
        ...settings.shift_timings
      }));
    }
  }, [settings]);

  const handleChange = (shift, field, value) => {
    const shiftKey = `shift_${shift.toLowerCase()}`;
    setShiftTimings(prev => ({
      ...prev,
      [shiftKey]: {
        ...(prev[shiftKey] || {}),
        name: `Shift ${shift}`,
        [field]: value
      }
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      const response = await axios.put(
        `${API_URL}/api/settings`,
        { shift_timings: shiftTimings },
        { withCredentials: true }
      );
      if (onUpdateSettings) {
        onUpdateSettings(response.data.settings);
      }
      setMessage({ type: 'success', text: 'Shift timings saved successfully!' });
    } catch (error) {
      console.error('Failed to save shift settings:', error);
      setMessage({ type: 'error', text: error.response?.data?.error || 'Failed to save shift timings.' });
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <p className="text-slate-500 text-sm">No settings found</p>;

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200/80 p-6 md:p-8 shadow-sm hover:shadow-md transition-all duration-200">
      <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
        <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
          <Clock size={24} weight="duotone" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-800">Shift Timings</h3>
          <p className="text-xs text-slate-500">Configure operational shift schedules for the factory.</p>
        </div>
      </div>

      {message.text && (
        <div className={`mb-6 p-3.5 rounded-xl text-sm font-medium border ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70' : 'bg-rose-50 text-rose-700 border-rose-200/70'
        }`}>
          {message.text}
        </div>
      )}

      <div className="space-y-4 max-w-3xl">
        {['A', 'B', 'C'].map(shift => {
          const shiftKey = `shift_${shift.toLowerCase()}`;
          return (
            <div key={shift} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center bg-slate-50/60 p-4 rounded-xl border border-slate-100">
              <div className="font-semibold text-slate-700 flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">
                  {shift}
                </span>
                <span>Shift {shift}</span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Start Time</label>
                <input
                  type="time"
                  required
                  value={shiftTimings[shiftKey]?.start || ''}
                  onChange={(e) => handleChange(shift, 'start', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">End Time</label>
                <input
                  type="time"
                  required
                  value={shiftTimings[shiftKey]?.end || ''}
                  onChange={(e) => handleChange(shift, 'end', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
                />
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="submit"
        disabled={saving}
        className="mt-8 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium text-sm transition-all shadow-sm shadow-blue-600/20 active:scale-[0.99] disabled:opacity-60"
      >
        {saving ? 'Saving Changes...' : 'Save Shift Changes'}
      </button>
    </form>
  );
}

function ThresholdSettings({ settings, onUpdateSettings }) {
  const [thresholds, setThresholds] = useState({
    humidity: { min: 50, max: 70 },
    temperature: { min: 20, max: 30 },
    power_imbalance: 10,
    long_stop_minutes: 30
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    if (settings?.thresholds) {
      setThresholds(prev => ({
        ...prev,
        ...settings.thresholds
      }));
    }
  }, [settings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      const response = await axios.put(
        `${API_URL}/api/settings`,
        { thresholds },
        { withCredentials: true }
      );
      if (onUpdateSettings) {
        onUpdateSettings(response.data.settings);
      }
      setMessage({ type: 'success', text: 'Threshold settings saved successfully!' });
    } catch (error) {
      console.error('Failed to save threshold settings:', error);
      setMessage({ type: 'error', text: error.response?.data?.error || 'Failed to save threshold settings.' });
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <p className="text-slate-500 text-sm">No settings found</p>;

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200/80 p-6 md:p-8 shadow-sm hover:shadow-md transition-all duration-200">
      <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
        <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
          <SlidersHorizontal size={24} weight="duotone" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-800">Alert Thresholds</h3>
          <p className="text-xs text-slate-500">Define min/max limits for real-time monitoring and alerts.</p>
        </div>
      </div>

      {message.text && (
        <div className={`mb-6 p-3.5 rounded-xl text-sm font-medium border ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70' : 'bg-rose-50 text-rose-700 border-rose-200/70'
        }`}>
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
        <div className="bg-slate-50/50 p-4 rounded-xl border border-slate-100 space-y-4">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Environmental Parameters</h4>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Humidity Min (%)</label>
              <input
                type="number"
                value={thresholds.humidity?.min ?? 50}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  humidity: { ...thresholds.humidity, min: Number(e.target.value) }
                })}
                className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Humidity Max (%)</label>
              <input
                type="number"
                value={thresholds.humidity?.max ?? 70}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  humidity: { ...thresholds.humidity, max: Number(e.target.value) }
                })}
                className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Temperature Min (°C)</label>
              <input
                type="number"
                value={thresholds.temperature?.min ?? 20}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  temperature: { ...thresholds.temperature, min: Number(e.target.value) }
                })}
                className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Temperature Max (°C)</label>
              <input
                type="number"
                value={thresholds.temperature?.max ?? 30}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  temperature: { ...thresholds.temperature, max: Number(e.target.value) }
                })}
                className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              />
            </div>
          </div>
        </div>

        <div className="bg-slate-50/50 p-4 rounded-xl border border-slate-100 space-y-4">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Machine & Power Limits</h4>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Power Imbalance Tolerance (%)</label>
            <input
              type="number"
              value={thresholds.power_imbalance ?? 10}
              onChange={(e) => setThresholds({
                ...thresholds,
                power_imbalance: Number(e.target.value)
              })}
              className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Long Stop Alert Threshold (minutes)</label>
            <input
              type="number"
              value={thresholds.long_stop_minutes ?? 30}
              onChange={(e) => setThresholds({
                ...thresholds,
                long_stop_minutes: Number(e.target.value)
              })}
              className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="mt-8 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium text-sm transition-all shadow-sm shadow-blue-600/20 active:scale-[0.99] disabled:opacity-60"
      >
        {saving ? 'Saving Changes...' : 'Save Threshold Changes'}
      </button>
    </form>
  );
}

function UsersSettings({
  users,
  pagination,
  onPageChange,
  roles,
  setRoles,
  showCreateUser,
  setShowCreateUser,
  newUser,
  setNewUser,
  createError,
  creatingUser,
  onCreateUser
}) {
  useEffect(() => {
    if (roles.length === 0 && setRoles) {
      axios.get(`${API_URL}/api/settings/roles`, { withCredentials: true })
        .then((res) => {
          if (res.data.roles && res.data.roles.length > 0) {
            setRoles(res.data.roles);
          }
        })
        .catch((err) => console.error('Failed to fetch roles for user form:', err));
    }
  }, [roles.length, setRoles]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div>
          <h3 className="text-lg font-bold text-slate-800">User Management</h3>
          <p className="text-xs text-slate-500">Create, edit, and assign factory permissions to system users.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateUser((isVisible) => !isVisible)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-all shadow-sm shadow-blue-600/20 active:scale-[0.99]"
        >
          {showCreateUser ? <X size={18} /> : <UserPlus size={18} />}
          <span>{showCreateUser ? 'Cancel' : 'Create User'}</span>
        </button>
      </div>

      {showCreateUser && (
        <form onSubmit={onCreateUser} className="grid grid-cols-1 gap-4 rounded-2xl border border-blue-100 bg-blue-50/40 p-6 md:grid-cols-2 shadow-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              required
              placeholder="e.g. John Doe"
              value={newUser.name}
              onChange={(event) => setNewUser({ ...newUser, name: event.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
            <input
              required
              type="email"
              placeholder="john@factory.com"
              value={newUser.email}
              onChange={(event) => setNewUser({ ...newUser, email: event.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Temporary Password</label>
            <input
              required
              minLength="8"
              type="password"
              placeholder="Minimum 8 characters"
              value={newUser.password}
              onChange={(event) => setNewUser({ ...newUser, password: event.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Role</label>
            <select
              required
              value={newUser.role_id}
              onChange={(event) => setNewUser({ ...newUser, role_id: event.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
            >
              <option value="">Select a role</option>
              {roles.map((role) => <option key={role._id} value={role._id}>{role.name}</option>)}
            </select>
          </div>
          {createError && <p className="text-xs text-rose-600 font-medium md:col-span-2">{createError}</p>}
          <div className="md:col-span-2 flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateUser(false)}
              className="px-4 py-2 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
            >
              Cancel
            </button>
            <button
              disabled={creatingUser}
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all disabled:opacity-60"
            >
              {creatingUser ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50/80 border-b border-slate-200/80">
            <tr>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">User</th>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">Email</th>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">Role</th>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {users.map((user) => (
              <tr key={user.user_id} className="hover:bg-blue-50/20 transition-colors duration-150">
                <td className="px-5 py-2.5 font-semibold text-slate-800">{user.name}</td>
                <td className="px-5 py-2.5 font-mono text-slate-600 text-xs">{user.email}</td>
                <td className="px-5 py-2.5">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/60 inline-flex items-center gap-1">
                    <ShieldCheck size={14} />
                    <span>{user.role_id?.name || user.role?.name || 'N/A'}</span>
                  </span>
                </td>
                <td className="px-5 py-2.5">
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                    user.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60' : 'bg-rose-50 text-rose-700 border border-rose-200/60'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${user.is_active ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                    <span>{user.is_active ? 'Active' : 'Inactive'}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-500" aria-live="polite">
          {pagination.total === 0
            ? 'No users found'
            : `Showing ${(pagination.page - 1) * pagination.limit + 1}–${Math.min(pagination.page * pagination.limit, pagination.total)} of ${pagination.total} users`}
        </p>
        <nav aria-label="User list pages" className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPageChange(pagination.page - 1)}
            disabled={pagination.page <= 1}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Previous
          </button>
          <span className="min-w-20 text-center text-sm text-slate-600" aria-label={`Page ${pagination.page} of ${pagination.totalPages || 1}`}>
            Page {pagination.page} of {pagination.totalPages || 1}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(pagination.page + 1)}
            disabled={pagination.page >= pagination.totalPages}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
          </button>
        </nav>
      </div>
    </div>
  );
}

function RolesSettings({
  roles,
  setRoles,
  showCreateRole,
  setShowCreateRole,
  newRole,
  setNewRole,
  roleError,
  creatingRole,
  onCreateRole
}) {
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [editRoleData, setEditRoleData] = useState({ name: '', description: '' });
  const [savingRoleId, setSavingRoleId] = useState(null);

  const handleStartEdit = (role) => {
    setEditingRoleId(role._id);
    setEditRoleData({
      name: role.name,
      description: role.description || ''
    });
  };

  const handleSaveEdit = async (roleId) => {
    if (!editRoleData.name.trim()) return;
    setSavingRoleId(roleId);
    try {
      const response = await axios.put(`${API_URL}/api/settings/roles/${roleId}`, {
        name: editRoleData.name,
        description: editRoleData.description
      }, { withCredentials: true });

      setRoles(roles.map(r => r._id === roleId ? response.data.role : r));
      setEditingRoleId(null);
    } catch (error) {
      alert(error.response?.data?.error || 'Failed to update role.');
    } finally {
      setSavingRoleId(null);
    }
  };

  const handleDeleteRole = async (roleId) => {
    if (!window.confirm('Are you sure you want to delete this role?')) return;
    try {
      await axios.delete(`${API_URL}/api/settings/roles/${roleId}`, { withCredentials: true });
      setRoles(roles.filter(r => r._id !== roleId));
    } catch (error) {
      alert(error.response?.data?.error || 'Failed to delete role.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div>
          <h3 className="text-lg font-bold text-slate-800">Role Management</h3>
          <p className="text-xs text-slate-500">Configure role names and descriptions for factory users.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateRole((isVisible) => !isVisible)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-all shadow-sm shadow-blue-600/20 active:scale-[0.99]"
        >
          {showCreateRole ? <X size={18} /> : <Plus size={18} />}
          <span>{showCreateRole ? 'Cancel' : 'Create Role'}</span>
        </button>
      </div>

      {showCreateRole && (
        <form onSubmit={onCreateRole} className="grid grid-cols-1 gap-4 rounded-2xl border border-blue-100 bg-blue-50/40 p-6 md:grid-cols-2 shadow-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Role Name</label>
            <input
              required
              placeholder="e.g. Shift Manager"
              value={newRole.name}
              onChange={(event) => setNewRole({ ...newRole, name: event.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <input
              placeholder="e.g. Manages shift operations"
              value={newRole.description}
              onChange={(event) => setNewRole({ ...newRole, description: event.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
            />
          </div>

          {roleError && <p className="text-xs text-rose-600 font-medium md:col-span-2">{roleError}</p>}
          
          <div className="md:col-span-2 flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateRole(false)}
              className="px-4 py-2 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
            >
              Cancel
            </button>
            <button
              disabled={creatingRole}
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all disabled:opacity-60"
            >
              {creatingRole ? 'Creating Role...' : 'Create Role'}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50/80 border-b border-slate-200/80">
            <tr>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider w-1/3">Role Name</th>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">Description</th>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider text-right w-28">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {roles.map((role) => {
              const isEditing = editingRoleId === role._id;

              return (
                <tr key={role._id} className="hover:bg-blue-50/20 transition-colors duration-150">
                  <td className="px-5 py-2.5 font-bold text-slate-800">
                    {isEditing ? (
                      <input
                        required
                        type="text"
                        value={editRoleData.name}
                        onChange={(e) => setEditRoleData({ ...editRoleData, name: e.target.value })}
                        className="w-full rounded-lg border border-blue-500 bg-white px-2.5 py-1 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                    ) : (
                      role.name
                    )}
                  </td>
                  <td className="px-5 py-2.5 text-slate-600">
                    {isEditing ? (
                      <input
                        type="text"
                        value={editRoleData.description}
                        onChange={(e) => setEditRoleData({ ...editRoleData, description: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                      />
                    ) : (
                      role.description || <span className="text-slate-400 italic">No description provided</span>
                    )}
                  </td>
                  <td className="px-5 py-2.5 text-right">
                    {isEditing ? (
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title="Save Changes"
                          disabled={savingRoleId === role._id}
                          onClick={() => handleSaveEdit(role._id)}
                          className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white transition-all flex items-center justify-center shadow-2xs disabled:opacity-50"
                        >
                          <Check size={16} weight="bold" />
                        </button>
                        <button
                          type="button"
                          title="Cancel"
                          onClick={() => setEditingRoleId(null)}
                          className="w-7 h-7 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-all flex items-center justify-center shadow-2xs"
                        >
                          <X size={16} weight="bold" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title="Edit Role"
                          onClick={() => handleStartEdit(role)}
                          className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center shadow-2xs"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          title="Delete Role"
                          onClick={() => handleDeleteRole(role._id)}
                          className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white transition-all flex items-center justify-center shadow-2xs"
                        >
                          <Trash size={16} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function WhatsAppSettings({ settings, onUpdateSettings }) {
  const [whatsapp, setWhatsapp] = useState({
    enabled: false,
    phone_numbers: []
  });
  const [phoneInput, setPhoneInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    if (settings?.whatsapp) {
      setWhatsapp(settings.whatsapp);
      setPhoneInput(settings.whatsapp.phone_numbers ? settings.whatsapp.phone_numbers.join(', ') : '');
    }
  }, [settings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: '', text: '' });

    const phoneArray = phoneInput.split(',').map(s => s.trim()).filter(Boolean);
    const updatedWhatsapp = {
      ...whatsapp,
      phone_numbers: phoneArray
    };

    try {
      const response = await axios.put(
        `${API_URL}/api/settings`,
        { whatsapp: updatedWhatsapp },
        { withCredentials: true }
      );
      if (onUpdateSettings) {
        onUpdateSettings(response.data.settings);
      }
      setMessage({ type: 'success', text: 'WhatsApp settings saved successfully!' });
    } catch (error) {
      console.error('Failed to save WhatsApp settings:', error);
      setMessage({ type: 'error', text: error.response?.data?.error || 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200/80 p-6 md:p-8 shadow-sm hover:shadow-md transition-all duration-200 max-w-3xl">
      <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
        <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
          <WhatsappLogo size={24} weight="duotone" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-800">WhatsApp Notifications</h3>
          <p className="text-xs text-slate-500">Configure instant messaging alert recipients for critical stops.</p>
        </div>
      </div>

      {message.text && (
        <div className={`mb-6 p-3.5 rounded-xl text-sm font-medium border ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70' : 'bg-rose-50 text-rose-700 border-rose-200/70'
        }`}>
          {message.text}
        </div>
      )}

      <div className="space-y-6">
        <label className="flex items-center gap-3 p-4 bg-slate-50/60 rounded-xl border border-slate-100 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={whatsapp.enabled}
            onChange={(e) => setWhatsapp({ ...whatsapp, enabled: e.target.checked })}
            className="w-5 h-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
          />
          <span className="font-semibold text-slate-800 text-sm">Enable WhatsApp Alert Notifications</span>
        </label>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Alert Phone Numbers (comma separated)</label>
          <input
            type="text"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="+1234567890, +0987654321"
            className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="mt-8 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-medium text-sm transition-all shadow-sm shadow-emerald-600/20 active:scale-[0.99] disabled:opacity-60"
      >
        {saving ? 'Saving...' : 'Save Notification Settings'}
      </button>
    </form>
  );
}

export default SettingsPage;
