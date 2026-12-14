import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Cpu, Plus, Pencil, Trash, X, Check, Funnel } from '@phosphor-icons/react';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function MachineMasterScreen() {
  const [machines, setMachines] = useState([]);
  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editingMachine, setEditingMachine] = useState(null);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    loom_number: '',
    type: 'Automatic',
    location: '',
    status: 'active',
    loom_group: ''
  });

  useEffect(() => {
    fetchGroups();
    fetchMachines();
  }, []);

  useEffect(() => {
    fetchMachines();
  }, [selectedGroup]);

  const fetchGroups = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/looms/groups/list`, { withCredentials: true });
      setGroups(response.data.groups || []);
    } catch (error) {
      console.error('Failed to fetch groups:', error);
    }
  };

  const fetchMachines = async () => {
    try {
      setLoading(true);
      let url = `${API_URL}/api/looms`;
      if (selectedGroup !== 'all') {
        url += `?group=${encodeURIComponent(selectedGroup)}`;
      }
      const response = await axios.get(url, { withCredentials: true });
      setMachines(response.data.looms || []);
    } catch (error) {
      console.error('Failed to fetch machines:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      if (editingMachine) {
        await axios.put(`${API_URL}/api/looms/${editingMachine._id}`, formData, { withCredentials: true });
      } else {
        await axios.post(`${API_URL}/api/looms`, formData, { withCredentials: true });
      }
      await fetchMachines();
      setShowForm(false);
      setEditingMachine(null);
    } catch (error) {
      console.error('Failed to save machine:', error);
      alert('Failed to save machine: ' + (error.response?.data?.error || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (machine) => {
    setEditingMachine(machine);
    setFormData({
      loom_number: machine.loom_number,
      type: machine.type || 'Automatic',
      location: machine.location || '',
      status: machine.status,
      loom_group: machine.loom_group || ''
    });
    setShowForm(true);
  };

  const handleDelete = async (machine) => {
    if (window.confirm(`Delete machine ${machine.loom_number}?`)) {
      try {
        setLoading(true);
        await axios.delete(`${API_URL}/api/looms/${machine._id}`, { withCredentials: true });
        await fetchMachines();
      } catch (error) {
        console.error('Failed to delete machine:', error);
        alert('Failed to delete machine');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header Container */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
            <Cpu size={24} weight="duotone" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800">Machine Master</h3>
            <p className="text-xs text-slate-500">Configure factory machine inventory, types, location, and group assignments.</p>
          </div>
        </div>

        <button
          onClick={() => {
            setShowForm(true);
            setEditingMachine(null);
            setFormData({ loom_number: '', type: 'Automatic', location: '', status: 'active', loom_group: '' });
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-all shadow-sm shadow-blue-600/20 active:scale-[0.99]"
        >
          {showForm ? <X size={18} /> : <Plus size={18} />}
          <span>{showForm ? 'Cancel' : 'Add Machine'}</span>
        </button>
      </div>

      {/* Filter & Count Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Funnel size={18} className="text-slate-400" />
          <label className="text-xs font-semibold text-slate-600">Filter by Group:</label>
          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
          >
            <option value="all">All Groups</option>
            {groups.map((group) => (
              <option key={group} value={group}>{group}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Total Machines:</span>
          <span className="px-3 py-1 bg-blue-50 text-blue-700 font-bold rounded-full text-xs border border-blue-100">
            {machines.length}
          </span>
        </div>
      </div>

      {/* Add / Edit Form Drawer */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-blue-50/40 rounded-2xl border border-blue-100 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-blue-100/60 pb-3">
            <h4 className="text-sm font-bold text-slate-800">{editingMachine ? 'Edit Machine Details' : 'Add New Machine'}</h4>
            <button type="button" onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600">
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Machine Number *</label>
              <input
                type="text"
                required
                placeholder="e.g. L-001"
                value={formData.loom_number}
                onChange={(e) => setFormData({...formData, loom_number: e.target.value})}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({...formData, type: e.target.value})}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              >
                <option>Automatic</option>
                <option>Semi-Automatic</option>
                <option>Manual</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
              <input
                type="text"
                placeholder="e.g. Main Floor - Section A"
                value={formData.location}
                onChange={(e) => setFormData({...formData, location: e.target.value})}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({...formData, status: e.target.value})}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              >
                <option value="active">Active</option>
                <option value="maintenance">Maintenance</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Loom Group</label>
              <select
                value={formData.loom_group}
                onChange={(e) => setFormData({...formData, loom_group: e.target.value})}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all"
              >
                <option value="">None</option>
                {groups.map((group) => (
                  <option key={group} value={group}>{group}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all disabled:opacity-60"
            >
              {loading ? 'Saving...' : 'Save Machine'}
            </button>
          </div>
        </form>
      )}

      {/* Machine Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50/80 border-b border-slate-200/80">
            <tr>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">Machine Number</th>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">Loom Group</th>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">Type</th>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">Location</th>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
              <th className="px-5 py-2.5 text-xs font-bold text-slate-500 uppercase tracking-wider text-right w-24">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {machines.length > 0 ? (
              machines.map((machine) => (
                <tr key={machine._id} className="hover:bg-blue-50/20 transition-colors duration-150">
                  <td className="px-5 py-2.5 font-bold font-mono text-slate-800">{machine.loom_number}</td>
                  <td className="px-5 py-2.5">
                    {machine.loom_group ? (
                      <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200/60 rounded-full text-xs font-semibold">
                        {machine.loom_group}
                      </span>
                    ) : (
                      <span className="text-slate-400 text-xs italic">-</span>
                    )}
                  </td>
                  <td className="px-5 py-2.5 text-slate-600">{machine.type || 'Automatic'}</td>
                  <td className="px-5 py-2.5 text-slate-600">{machine.location || 'Main Floor'}</td>
                  <td className="px-5 py-2.5">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                      machine.status === 'running' || machine.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                        : machine.status === 'stopped' || machine.status === 'inactive'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200/60'
                        : 'bg-amber-50 text-amber-700 border border-amber-200/60'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        machine.status === 'running' || machine.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}></span>
                      <span>{(machine.status || 'ACTIVE').toUpperCase()}</span>
                    </span>
                  </td>
                  <td className="px-5 py-2.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        aria-label={`Edit machine ${machine.loom_number}`}
                        onClick={() => handleEdit(machine)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <Pencil size={15} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete machine ${machine.loom_number}`}
                        onClick={() => handleDelete(machine)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-rose-700 transition-colors hover:border-rose-300 hover:bg-rose-50"
                      >
                        <Trash size={15} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" className="px-5 py-8 text-center text-slate-400 italic">
                  {loading ? 'Loading machines...' : 'No machines found.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default MachineMasterScreen;
