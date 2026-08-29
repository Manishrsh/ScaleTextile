import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { ShieldCheck, Info, Check } from '@phosphor-icons/react';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function RolePermissionScreen() {
  const [roles, setRoles] = useState([]);
  const [permissionMenus, setPermissionMenus] = useState([]);
  const [permissions, setPermissions] = useState({});
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchRoles = async () => {
      try {
        const [rolesResponse, permissionsResponse] = await Promise.all([
          axios.get(`${API_URL}/api/settings/roles`, { withCredentials: true }),
          axios.get(`${API_URL}/api/settings/permissions`, { withCredentials: true })
        ]);
        const rolesData = rolesResponse.data.roles || [];
        const menuPermissions = (permissionsResponse.data.permissions || []).map((permission) => permission.name);
        setRoles(rolesData);
        setPermissionMenus(menuPermissions);
        
        // Initialize permissions
        const perms = {};
        rolesData.forEach(role => {
          perms[role._id] = {};
          menuPermissions.forEach(menu => {
            perms[role._id][menu] = {
              canView: role.permissions?.menus?.includes(menu) || false,
              canEdit: role.permissions?.apis?.includes('*') || false
            };
          });
        });
        setPermissions(perms);
        if (rolesData.length > 0 && !selectedRoleId) {
          setSelectedRoleId(rolesData[0]._id);
        }
      } catch (error) {
        console.error('Failed to fetch roles:', error);
      }
    };

    fetchRoles();
  }, []);

  const handlePermissionChange = (roleId, menu, type) => {
    setPermissions({
      ...permissions,
      [roleId]: {
        ...permissions[roleId],
        [menu]: {
          ...permissions[roleId][menu],
          [type]: !permissions[roleId][menu][type]
        }
      }
    });
  };

  const handleSave = async () => {
    if (!selectedRoleId) return;
    setSaving(true);

    try {
      const rolePermissions = permissions[selectedRoleId] || {};
      const canEdit = Object.values(rolePermissions).some((permission) => permission.canEdit);

      await axios.put(`${API_URL}/api/settings/roles/${selectedRoleId}`, {
        permissions: {
          menus: permissionMenus.filter((menu) => rolePermissions[menu]?.canView),
          apis: canEdit ? ['*'] : []
        }
      }, { withCredentials: true });
      alert('Permissions saved successfully.');
    } catch (error) {
      alert(error.response?.data?.error || 'Failed to save permissions.');
    } finally {
      setSaving(false);
    }
  };

  const selectedRole = roles.find((role) => role._id === selectedRoleId);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
            <ShieldCheck size={24} weight="duotone" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800">Role Permissions</h3>
            <p className="text-xs text-slate-500">Configure menu view and edit permissions for each role.</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <span>Select Role:</span>
            <select
              value={selectedRoleId}
              onChange={(event) => setSelectedRoleId(event.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
            >
              <option value="">Select a role</option>
              {roles.map((role) => <option key={role._id} value={role._id}>{role.name}</option>)}
            </select>
          </label>

          <button
            onClick={handleSave}
            disabled={!selectedRoleId || saving}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-all shadow-sm shadow-blue-600/20 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Check size={16} weight="bold" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {selectedRole ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200/80">
              <tr>
                <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">Accessible Menu</th>
                <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider text-center w-36">View Access</th>
                <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider text-center w-36">Edit Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {permissionMenus.map(menu => (
                <tr key={menu} className="hover:bg-blue-50/20 transition-colors duration-150">
                  <td className="px-5 py-2.5 font-semibold text-slate-800">{menu}</td>
                  <td className="px-5 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={permissions[selectedRoleId]?.[menu]?.canView || false}
                      onChange={() => handlePermissionChange(selectedRoleId, menu, 'canView')}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </td>
                  <td className="px-5 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={permissions[selectedRoleId]?.[menu]?.canEdit || false}
                      onChange={() => handlePermissionChange(selectedRoleId, menu, 'canEdit')}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          Select a role above to view and configure its menu permissions.
        </div>
      )}

      <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-4 flex items-start gap-3">
        <Info size={20} className="text-blue-600 flex-shrink-0 mt-0.5" weight="duotone" />
        <p className="text-xs text-slate-600 leading-relaxed">
          <strong className="text-blue-900">Permission Scope:</strong> <strong>View Access</strong> allows users with this role to navigate to the menu and read data. <strong>Edit Access</strong> grants permission to create, update, and delete entries within that menu.
        </p>
      </div>
    </div>
  );
}

export default RolePermissionScreen;
