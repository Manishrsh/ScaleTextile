import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Trash, Plus,FileCIcon , Edit2, X } from '@phosphor-icons/react';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function GroupConfigScreen() {
  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [availableLooms, setAvailableLooms] = useState([]);
  const [availableEmployees, setAvailableEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    assigned_employee_id: '',
    assigned_employee_name: ''
  });

  // Fetch groups and looms on mount
  useEffect(() => {
    fetchGroups();
    fetchAvailableLooms();
    fetchEmployees();
  }, []);

  const fetchGroups = async (currentGroupId) => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_URL}/api/groups`, {
        withCredentials: true
      });
      const fetchedGroups = response.data.groups || [];
      setGroups(fetchedGroups);

      if (fetchedGroups.length > 0) {
        const groupToSelect = fetchedGroups.find(g => g._id === currentGroupId) || fetchedGroups[0];
        setSelectedGroup(groupToSelect);
      } else {
        setSelectedGroup(null);
      }
    } catch (err) {
      setError('Failed to fetch groups');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAvailableLooms = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/looms`, {
        withCredentials: true
      });
      setAvailableLooms(response.data.looms || []);
    } catch (err) {
      console.error('Failed to fetch looms:', err);
    }
  };

  const fetchEmployees = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/transactions/employees`, {
        withCredentials: true
      });
      setAvailableEmployees(response.data.employees || []);
    } catch (err) {
      console.error('Failed to fetch employees:', err);
    }
  };

  const handleAddGroup = async (e) => {
    e.preventDefault();
    try {
      const response = await axios.post(`${API_URL}/api/groups`, formData, {
        withCredentials: true
      });
      setGroups([...groups, response.data.group]);
      setSelectedGroup(response.data.group);
      setShowAddForm(false);
      setFormData({ name: '', description: '', assigned_employee_id: '', assigned_employee_name: '' });
      setSuccess('Group created successfully');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create group');
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleEditGroup = async (e) => {
    e.preventDefault();
    try {
      const response = await axios.put(`${API_URL}/api/groups/${selectedGroup._id}`, formData, {
        withCredentials: true
      });
      setGroups(groups.map(g => g._id === selectedGroup._id ? response.data.group : g));
      setSelectedGroup(response.data.group);
      setShowEditForm(false);
      setSuccess('Group updated successfully');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update group');
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleDeleteGroup = async () => {
    if (!window.confirm('Are you sure you want to delete this group?')) return;
    
    try {
      await axios.delete(`${API_URL}/api/groups/${selectedGroup._id}`, {
        withCredentials: true
      });
      setGroups(groups.filter(g => g._id !== selectedGroup._id));
      setSelectedGroup(groups.length > 1 ? groups[0] : null);
      setSuccess('Group deleted successfully');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete group');
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleAddLoomToGroup = async (loomId) => {
    try {
      await axios.post(
        `${API_URL}/api/groups/${selectedGroup._id}/add-loom/${loomId}`,
        {},
        { withCredentials: true }
      );
      await fetchGroups(selectedGroup._id);
      setSuccess('Loom added to group');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to add loom');
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleRemoveLoomFromGroup = async (loomId) => {
    try {
      await axios.post(
        `${API_URL}/api/groups/${selectedGroup._id}/remove-loom/${loomId}`,
        {},
        { withCredentials: true }
      );
      await fetchGroups(selectedGroup._id);
      setSuccess('Loom removed from group');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to remove loom');
      setTimeout(() => setError(null), 3000);
    }
  };

  const openEditForm = () => {
    setFormData({
      name: selectedGroup.name,
      description: selectedGroup.description || '',
      assigned_employee_id: selectedGroup.assigned_employee_id?._id || '',
      assigned_employee_name: selectedGroup.assigned_employee_name || ''
    });
    setShowEditForm(true);
  };

  const openAddForm = () => {
    setFormData({ name: '', description: '', assigned_employee_id: '', assigned_employee_name: '' });
    setShowAddForm(true);
  };

  // Calculate all loom IDs currently assigned to any group
  const allAssignedLoomIds = new Set();
  groups.forEach(g => {
    if (g.looms) {
      g.looms.forEach(l => allAssignedLoomIds.add(l._id));
    }
  });

  const unassignedLooms = availableLooms.filter(l => !allAssignedLoomIds.has(l._id));

  return (
    <div className="space-y-6 pb-6">
      {/* Alert Messages */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start justify-between">
          <span className="text-red-800">{error}</span>
          <button onClick={() => setError(null)} className="text-red-600">
            <X size={20} />
          </button>
        </div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start justify-between">
          <span className="text-green-800">{success}</span>
          <button onClick={() => setSuccess(null)} className="text-green-600">
            <X size={20} />
          </button>
        </div>
      )}

      {/* Add/Edit Form Modal */}
      {(showAddForm || showEditForm) && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>
                {showAddForm ? 'Add New Group' : 'Edit Group'}
              </h3>
              <button onClick={() => { setShowAddForm(false); setShowEditForm(false); }} className="text-gray-500">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={showAddForm ? handleAddGroup : handleEditGroup} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Group Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Enter group name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Enter group description"
                  rows="3"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Assign Employee</label>
                <select
                  value={formData.assigned_employee_id}
                  onChange={(e) => {
                    const emp = availableEmployees.find(emp => emp._id === e.target.value);
                    setFormData({
                      ...formData,
                      assigned_employee_id: e.target.value,
                      assigned_employee_name: emp?.name || ''
                    });
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">Select an employee</option>
                  {availableEmployees.map(emp => (
                    <option key={emp._id} value={emp._id}>{emp.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 justify-end pt-4">
                <button
                  type="button"
                  onClick={() => { setShowAddForm(false); setShowEditForm(false); }}
                  className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-white rounded-md"
                  style={{ backgroundColor: 'rgb(29, 78, 216)' }}
                >
                  {showAddForm ? 'Create Group' : 'Update Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Group List */}
        <div className="bg-white rounded-lg border border-slate-200 p-4 h-fit">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Groups</h3>
            <button
              onClick={openAddForm}
              className="flex items-center gap-2 px-3 py-2 text-white rounded-md text-sm"
              style={{ backgroundColor: 'rgb(29, 78, 216)' }}
            >
              <Plus size={16} />
              Add
            </button>
          </div>

          {loading ? (
            <div className="text-center py-8 text-gray-500">Loading...</div>
          ) : groups.length === 0 ? (
            <div className="text-center py-8 text-gray-500">No groups found</div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {groups.map(group => (
                <div
                  key={group._id}
                  onClick={() => setSelectedGroup(group)}
                  className={`p-3 rounded-md cursor-pointer border-2 transition-colors ${
                    selectedGroup?._id === group._id 
                      ? 'border-blue-500 bg-blue-50' 
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="font-bold text-sm">{group.name}</p>
                  <p className="text-xs text-gray-500">{group.looms?.length || 0} looms</p>
                  {group.assigned_employee_name && (
                    <p className="text-xs text-gray-600">Emp: {group.assigned_employee_name}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Group Details & Loom Selector */}
        {selectedGroup ? (
          <div className="lg:col-span-2 bg-white rounded-lg border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>
                Configure {selectedGroup.name}
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={openEditForm}
                  className="flex items-center gap-2 px-3 py-2 text-blue-600 border border-blue-200 rounded-md hover:bg-blue-50 text-sm"
                >
                  <FileCIcon size={16} />
                  Edit
                </button>
                <button
                  onClick={handleDeleteGroup}
                  className="flex items-center gap-2 px-3 py-2 text-red-600 border border-red-200 rounded-md hover:bg-red-50 text-sm"
                >
                  <Trash size={16} />
                  Delete
                </button>
              </div>
            </div>

            {selectedGroup.description && (
              <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-md">
                <p className="text-sm text-gray-700">{selectedGroup.description}</p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Current Looms */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-3">Assigned Looms ({selectedGroup.looms?.length || 0})</h4>
                <div className="space-y-2 max-h-64 overflow-y-auto border border-gray-200 rounded-md p-3 bg-gray-50">
                  {selectedGroup.looms && selectedGroup.looms.length > 0 ? (
                    selectedGroup.looms.map(loom => (
                      <div key={loom._id} className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-md">
                        <div>
                          <span className="font-mono font-bold text-sm">{loom.loom_number}</span>
                          <p className="text-xs text-gray-500">Status: {loom.status}</p>
                        </div>
                        <button
                          onClick={() => handleRemoveLoomFromGroup(loom._id)}
                          className="text-red-600 hover:text-red-800 font-medium text-sm"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-center text-gray-500 text-sm py-4">No looms assigned</p>
                  )}
                </div>
              </div>

              {/* Available Looms */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-3">Available Looms ({unassignedLooms.length})</h4>
                <div className="space-y-2 max-h-64 overflow-y-auto border border-gray-200 rounded-md p-3 bg-gray-50">
                  {unassignedLooms.length > 0 ? (
                    unassignedLooms.map(loom => (
                      <div key={loom._id} className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-md">
                        <div>
                          <span className="font-mono font-bold text-sm">{loom.loom_number}</span>
                          <p className="text-xs text-gray-500">Status: {loom.status}</p>
                        </div>
                        <button
                          onClick={() => handleAddLoomToGroup(loom._id)}
                          className="text-green-600 hover:text-green-800 font-medium text-sm"
                        >
                          Add
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-center text-gray-500 text-sm py-4">All looms assigned</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="lg:col-span-2 bg-white rounded-lg border border-slate-200 p-6 flex items-center justify-center text-gray-500">
            <p>Select a group to configure</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default GroupConfigScreen;
