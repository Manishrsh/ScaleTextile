import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const MENUS = [
  'Dashboard', 'Loom Monitoring', 'Power Monitoring', 'H-Plant Monitoring',
  'Compressor Monitoring', 'Analytics', 'Order/Beam/Warp', 'Transactions',
  'Reports', 'Settings'
];

function RolePermissionScreen() {
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState({});

  useEffect(() => {
    const fetchRoles = async () => {
      try {
        const response = await axios.get(`${API_URL}/api/settings/roles`, { withCredentials: true });
        const rolesData = response.data.roles || [];
        setRoles(rolesData);
        
        // Initialize permissions
        const perms = {};
        rolesData.forEach(role => {
          perms[role._id] = {};
          MENUS.forEach(menu => {
            perms[role._id][menu] = {
              canView: role.permissions?.menus?.includes(menu) || false,
              canEdit: role.permissions?.apis?.includes('*') || false
            };
          });
        });
        setPermissions(perms);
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

  const handleSave = () => {
    alert('Permissions saved! Backend integration needed.');
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Role & Permission Matrix</h3>
        <button
          onClick={handleSave}
          className="px-6 py-2 text-white rounded-md font-medium"
          style={{ backgroundColor: 'rgb(29, 78, 216)' }}
        >
          Save Changes
        </button>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-x-auto">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase sticky left-0 bg-slate-50">Menu</th>
              {roles.map(role => (
                <th key={role._id} className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase" colSpan="2">
                  {role.name}
                </th>
              ))}
            </tr>
            <tr>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-400 sticky left-0 bg-slate-50"></th>
              {roles.map(role => (
                <React.Fragment key={role._id}>
                  <th className="px-2 py-2 text-center text-xs font-medium text-gray-400">View</th>
                  <th className="px-2 py-2 text-center text-xs font-medium text-gray-400">Edit</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {MENUS.map(menu => (
              <tr key={menu} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium sticky left-0 bg-white">{menu}</td>
                {roles.map(role => (
                  <React.Fragment key={role._id}>
                    <td className="px-2 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={permissions[role._id]?.[menu]?.canView || false}
                        onChange={() => handlePermissionChange(role._id, menu, 'canView')}
                        className="w-4 h-4"
                      />
                    </td>
                    <td className="px-2 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={permissions[role._id]?.[menu]?.canEdit || false}
                        onChange={() => handlePermissionChange(role._id, menu, 'canEdit')}
                        className="w-4 h-4"
                      />
                    </td>
                  </React.Fragment>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-sm text-blue-800">
          <strong>Note:</strong> View permission allows users to see the menu and read data. Edit permission allows users to create, update, and delete data.
        </p>
      </div>
    </div>
  );
}

export default RolePermissionScreen;
