import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { ShieldCheck, Info, Check, MagnifyingGlass } from '@phosphor-icons/react';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function RolePermissionScreen({ canEdit = false }) {
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    Promise.all([
      axios.get(`${API_URL}/api/settings/roles`, { withCredentials: true }),
      axios.get(`${API_URL}/api/settings/permissions`, { withCredentials: true }),
    ]).then(([rolesResponse, permissionsResponse]) => {
      if (!isCurrent) return;
      const roleList = rolesResponse.data.roles || [];
      setRoles(roleList);
      setPermissions(permissionsResponse.data.permissions || []);
      setSelectedRoleId((current) => current || roleList[0]?._id || '');
    }).catch((fetchError) => {
      console.error('Failed to fetch role permissions:', fetchError);
      if (isCurrent) setError(fetchError.response?.data?.error || 'Unable to load role permissions.');
    });
    return () => { isCurrent = false; };
  }, []);

  const selectedRole = roles.find((role) => String(role._id) === String(selectedRoleId));
  const selectedCodes = new Set(selectedRole?.permissionCodes || []);

  const updateSelectedPermissions = (update) => {
    setSaved(false);
    setRoles((currentRoles) => currentRoles.map((role) => {
      if (String(role._id) !== String(selectedRoleId)) return role;
      return { ...role, permissionCodes: update(new Set(role.permissionCodes || [])) };
    }));
  };

  const togglePermission = (code) => {
    updateSelectedPermissions((codes) => {
      if (codes.has(code)) codes.delete(code);
      else codes.add(code);
      return [...codes];
    });
  };

  const grantAllPermissions = () => {
    updateSelectedPermissions(() => permissions.map(({ code }) => code));
  };

  const clearAllPermissions = () => updateSelectedPermissions(() => []);

  const handleSave = async () => {
    if (!selectedRole || !canEdit) return;
    setSaving(true);
    setError('');
    try {
      await axios.put(`${API_URL}/api/settings/roles/${selectedRoleId}`, {
        permissionCodes: selectedRole.permissionCodes || [],
      }, { withCredentials: true });
      setSaved(true);
    } catch (saveError) {
      setError(saveError.response?.data?.error || 'Failed to save permissions.');
    } finally {
      setSaving(false);
    }
  };

  const groupedPermissions = permissions.reduce((groups, permission) => {
    const category = permission.code.startsWith('menu:') ? 'Navigation' : permission.code.replace(/^api:/, '').split('.')[0];
    const matchesSearch = `${permission.name} ${permission.description || ''} ${permission.code}`
      .toLowerCase()
      .includes(searchTerm.trim().toLowerCase());
    if (matchesSearch) (groups[category] ||= []).push(permission);
    return groups;
  }, {});

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600"><ShieldCheck size={24} weight="duotone" /></div>
          <div>
            <h3 className="text-lg font-bold text-slate-800">Role Permissions</h3>
            <p className="text-sm leading-relaxed text-slate-500">Choose exactly what each role can open and change.</p>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <span>Select role</span>
            <select
              value={selectedRoleId}
              onChange={(event) => setSelectedRoleId(event.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <option value="">Select a role</option>
              {roles.map((role) => <option key={role._id} value={role._id}>{role.name}</option>)}
            </select>
          </label>
          <button
            type="button"
            onClick={handleSave}
            disabled={!selectedRole || saving || !canEdit}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check size={16} weight="bold" />
            <span>{saving ? 'Saving…' : 'Save changes'}</span>
          </button>
        </div>
      </header>

      {selectedRole && (
        <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between" aria-label="Permission controls">
          <label className="flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-slate-500 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
            <MagnifyingGlass size={18} aria-hidden="true" />
            <span className="sr-only">Search permissions</span>
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search permissions"
              className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
              aria-label="Search permissions"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm text-slate-500">{selectedCodes.size} of {permissions.length} granted</span>
            <button type="button" onClick={grantAllPermissions} disabled={!canEdit} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">Grant all</button>
            <button type="button" onClick={clearAllPermissions} disabled={!canEdit} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">Clear all</button>
          </div>
        </section>
      )}

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {saved && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Permission changes saved.</p>}
      {!canEdit && <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">You have read-only access to role grants.</p>}

      {selectedRole ? (
        <div className="flex flex-col gap-4">
          {Object.entries(groupedPermissions).map(([category, categoryPermissions]) => (
            <section key={category} aria-labelledby={`permission-group-${category}`} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <h4 id={`permission-group-${category}`} className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-sm font-semibold capitalize text-slate-800">{category.replaceAll('_', ' ')}</h4>
              <ul className="divide-y divide-slate-100">
                {categoryPermissions.map((permission) => (
                  <li key={permission.code} className="flex items-start justify-between gap-4 px-5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">{permission.description || permission.name}</p>
                      <code className="text-xs text-slate-500">{permission.code}</code>
                    </div>
                    <label className="flex shrink-0 items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={selectedCodes.has(permission.code)}
                        disabled={!canEdit}
                        onChange={() => togglePermission(permission.code)}
                        aria-label={`Grant ${permission.code} to ${selectedRole.name}`}
                        className="size-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                      Granted
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">Select a role to configure its explicit permission grants.</div>
      )}

      <aside className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-sm leading-relaxed text-slate-700">
        <Info size={20} className="mt-0.5 shrink-0 text-blue-700" weight="duotone" />
        <p>Saving replaces this role&apos;s current grants with the checked permissions. Use the search and bulk actions to manage access quickly.</p>
      </aside>
    </main>
  );
}

export default RolePermissionScreen;
