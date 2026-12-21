import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Stack, Plus, Pencil, Trash, X, User, Cpu, FloppyDisk } from '@phosphor-icons/react';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

const getLoomId = (loom) => String(loom?._id ?? loom?.id);
const getLoomIds = (group) => (group?.looms || []).map(getLoomId);
const haveSameLooms = (first = [], second = []) => (
  first.length === second.length && first.every((loomId, index) => loomId === second[index])
);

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
  const [savedLoomIdsByGroup, setSavedLoomIdsByGroup] = useState({});
  const [savingLoomChanges, setSavingLoomChanges] = useState(false);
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
      setSavedLoomIdsByGroup(Object.fromEntries(
        fetchedGroups.map(group => [group._id, getLoomIds(group)]),
      ));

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
      setSavedLoomIdsByGroup(prev => ({
        ...prev,
        [response.data.group._id]: getLoomIds(response.data.group),
      }));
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
      setSavedLoomIdsByGroup(prev => {
        const next = { ...prev };
        delete next[selectedGroup._id];
        return next;
      });
      setSelectedGroup(groups.length > 1 ? groups[0] : null);
      setSuccess('Group deleted successfully');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete group');
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleAddLoomToGroup = (loom) => {
    if (!selectedGroup || getLoomIds(selectedGroup).includes(getLoomId(loom))) return;

    const nextLooms = [...(selectedGroup.looms || []), loom];
    setGroups(currentGroups => currentGroups.map(group => (
      group._id === selectedGroup._id ? { ...group, looms: nextLooms } : group
    )));
    setSelectedGroup(currentGroup => currentGroup ? { ...currentGroup, looms: nextLooms } : currentGroup);
    setSuccess('Loom added. Click Save to apply changes.');
    setTimeout(() => setSuccess(null), 3000);
  };

  const handleRemoveLoomFromGroup = (loomId) => {
    if (!selectedGroup) return;

    const nextLooms = (selectedGroup.looms || []).filter(loom => getLoomId(loom) !== String(loomId));
    setGroups(currentGroups => currentGroups.map(group => (
      group._id === selectedGroup._id ? { ...group, looms: nextLooms } : group
    )));
    setSelectedGroup(currentGroup => currentGroup ? { ...currentGroup, looms: nextLooms } : currentGroup);
    setSuccess('Loom removed. Click Save to apply changes.');
    setTimeout(() => setSuccess(null), 3000);
  };

  const handleSaveLoomChanges = async () => {
    if (!selectedGroup || !hasPendingLoomChanges || savingLoomChanges) return;

    try {
      setSavingLoomChanges(true);
      const response = await axios.put(
        `${API_URL}/api/groups/${selectedGroup._id}`,
        { looms: getLoomIds(selectedGroup) },
        { withCredentials: true },
      );
      const savedGroup = response.data.group;
      setGroups(currentGroups => currentGroups.map(group => (
        group._id === savedGroup._id ? savedGroup : group
      )));
      setSelectedGroup(savedGroup);
      setSavedLoomIdsByGroup(prev => ({
        ...prev,
        [savedGroup._id]: getLoomIds(savedGroup),
      }));
      setSuccess('Loom changes saved successfully');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save loom changes');
      setTimeout(() => setError(null), 3000);
    } finally {
      setSavingLoomChanges(false);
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
  const hasPendingLoomChanges = selectedGroup
    ? !haveSameLooms(getLoomIds(selectedGroup), savedLoomIdsByGroup[selectedGroup._id] || [])
    : false;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Alert Messages */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <span className="text-rose-800 text-sm font-medium">{error}</span>
          <button onClick={() => setError(null)} className="text-rose-600 hover:text-rose-800">
            <X size={18} />
          </button>
        </div>
      )}
      {success && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between shadow-sm">
          <span className="text-emerald-800 text-sm font-medium">{success}</span>
          <button onClick={() => setSuccess(null)} className="text-emerald-600 hover:text-emerald-800">
            <X size={18} />
          </button>
        </div>
      )}

      {/* Header Container */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
            <Stack size={24} weight="duotone" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800">Machine Group Configuration</h3>
            <p className="text-xs text-slate-500">Group looms together for collective monitoring, reporting, and supervisor assignments.</p>
          </div>
        </div>

        <button
          onClick={openAddForm}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-all shadow-sm shadow-blue-600/20 active:scale-[0.99]"
        >
          <Plus size={18} />
          <span>Create New Group</span>
        </button>
      </div>

      {/* Add / Edit Form Modal */}
      {(showAddForm || showEditForm) && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-800">
                {showAddForm ? 'Create New Machine Group' : 'Edit Machine Group'}
              </h3>
              <button onClick={() => { setShowAddForm(false); setShowEditForm(false); }} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={showAddForm ? handleAddGroup : handleEditGroup} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Group Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
                  placeholder="e.g. Group A - High Speed Looms"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
                  placeholder="e.g. Main weaving section looms 01-10"
                  rows="3"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Supervisor / Manager</label>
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
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
                >
                  <option value="">Select an employee</option>
                  {availableEmployees.map(emp => (
                    <option key={emp._id} value={emp._id}>{emp.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 justify-end pt-3">
                <button
                  type="button"
                  onClick={() => { setShowAddForm(false); setShowEditForm(false); }}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all"
                >
                  {showAddForm ? 'Create Group' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Group List Panel */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h4 className="text-sm font-bold text-slate-800">Factory Groups</h4>
            <button
              onClick={openAddForm}
              className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center shadow-2xs"
              title="Add Group"
            >
              <Plus size={16} />
            </button>
          </div>

          {loading ? (
            <div className="text-center py-8 text-slate-400 text-xs italic">Loading groups...</div>
          ) : groups.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-xs italic">No groups found</div>
          ) : (
            <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
              {groups.map(group => {
                const isSelected = selectedGroup?._id === group._id;

                return (
                  <div
                    key={group._id}
                    onClick={() => setSelectedGroup(group)}
                    className={`p-3.5 rounded-xl cursor-pointer border transition-all ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50/50 shadow-xs'
                        : 'border-slate-100 hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-slate-800 text-sm">{group.name}</p>
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-full">
                        {group.looms?.length || 0} looms
                      </span>
                    </div>
                    {group.assigned_employee_name && (
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                        <User size={12} className="text-slate-400" />
                        <span>Supervisor: {group.assigned_employee_name}</span>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Group Details & Loom Manager Panel */}
        {selectedGroup ? (
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-800">
                  {selectedGroup.name}
                </h3>
                {selectedGroup.description && (
                  <p className="text-xs text-slate-500 mt-0.5">{selectedGroup.description}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveLoomChanges}
                  disabled={!hasPendingLoomChanges || savingLoomChanges}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                >
                  <FloppyDisk size={15} />
                  <span>{savingLoomChanges ? 'Saving...' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  onClick={openEditForm}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <Pencil size={15} />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeleteGroup}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-rose-700 transition-colors hover:border-rose-300 hover:bg-rose-50"
                >
                  <Trash size={15} />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Assigned Looms Panel */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Assigned Looms ({selectedGroup.looms?.length || 0})
                  </h4>
                  {hasPendingLoomChanges && (
                    <span className="text-[10px] font-semibold text-amber-600">Unsaved changes</span>
                  )}
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto rounded-xl border border-slate-100 p-3 bg-slate-50/40">
                  {selectedGroup.looms && selectedGroup.looms.length > 0 ? (
                    selectedGroup.looms.map(loom => (
                      <div key={loom._id} className="flex items-center justify-between p-3 bg-emerald-50/80 border border-emerald-200/60 rounded-xl shadow-2xs">
                        <div className="flex items-center gap-2">
                          <Cpu size={18} className="text-emerald-700" />
                          <div>
                            <span className="font-mono font-bold text-slate-800 text-sm">{loom.loom_number}</span>
                            <p className="text-[10px] text-emerald-800 font-semibold uppercase">Status: {loom.status || 'Active'}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleRemoveLoomFromGroup(loom._id)}
                          className="px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100/80 rounded-lg transition-all"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-center text-slate-400 text-xs py-8 italic">No looms assigned to this group</p>
                  )}
                </div>
              </div>

              {/* Available Looms Panel */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Available Looms ({unassignedLooms.length})
                  </h4>
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto rounded-xl border border-slate-100 p-3 bg-slate-50/40">
                  {unassignedLooms.length > 0 ? (
                    unassignedLooms.map(loom => (
                      <div key={loom._id} className="flex items-center justify-between p-3 bg-white border border-slate-200/80 rounded-xl shadow-2xs">
                        <div className="flex items-center gap-2">
                          <Cpu size={18} className="text-slate-500" />
                          <div>
                            <span className="font-mono font-bold text-slate-800 text-sm">{loom.loom_number}</span>
                            <p className="text-[10px] text-slate-500 uppercase">Status: {loom.status || 'Active'}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleAddLoomToGroup(loom)}
                          className="px-2.5 py-1 text-xs font-semibold text-emerald-600 hover:bg-emerald-50 rounded-lg border border-emerald-200 transition-all"
                        >
                          + Add
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-center text-slate-400 text-xs py-8 italic">All factory looms are assigned</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-12 flex flex-col items-center justify-center text-center text-slate-400 shadow-sm">
            <Stack size={32} className="text-slate-300 mb-2" />
            <p className="text-sm font-medium">Select a group from the list to view and configure looms</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default GroupConfigScreen;
