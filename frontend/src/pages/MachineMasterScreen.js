import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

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
    if (window.confirm(`Delete ${machine.loom_number}?`)) {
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
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Machine Master</h3>
        <button
          onClick={() => { setShowForm(true); setEditingMachine(null); setFormData({ loom_number: '', type: 'Automatic', location: '', status: 'active', loom_group: '' }); }}
          className="px-4 py-2 text-white rounded-md font-medium"
          style={{ backgroundColor: 'rgb(29, 78, 216)' }}
        >
          Add Machine
        </button>
      </div>

      {/* Group Filter */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="flex items-center gap-4">
          <label className="block text-sm font-medium text-gray-700">Filter by Group:</label>
          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-md text-sm"
          >
            <option value="all">All Groups</option>
            {groups.map((group) => (
              <option key={group} value={group}>{group}</option>
            ))}
          </select>
          <p className="text-sm text-gray-600 ml-auto">
            Total Machines: <span className="font-bold">{machines.length}</span>
          </p>
        </div>
      </div>

      {showForm && (
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h4 className="text-lg font-bold mb-4">{editingMachine ? 'Edit Machine' : 'Add New Machine'}</h4>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Machine Number</label>
              <input
                type="text"
                required
                value={formData.loom_number}
                onChange={(e) => setFormData({...formData, loom_number: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({...formData, type: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              >
                <option>Automatic</option>
                <option>Semi-Automatic</option>
                <option>Manual</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
              <input
                type="text"
                value={formData.location}
                onChange={(e) => setFormData({...formData, location: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({...formData, status: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              >
                <option value="active">Active</option>
                <option value="maintenance">Maintenance</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Loom Group</label>
              <select
                value={formData.loom_group}
                onChange={(e) => setFormData({...formData, loom_group: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              >
                <option value="">None</option>
                {groups.map((group) => (
                  <option key={group} value={group}>{group}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2 flex gap-2">
              <button type="submit" className="px-4 py-2 bg-green-600 text-white rounded-md font-medium">Save</button>
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 bg-gray-600 text-white rounded-md font-medium">Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Machine Number</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Group</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {machines.length > 0 ? (
              machines.map((machine) => (
                <tr key={machine._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-bold">{machine.loom_number}</td>
                  <td className="px-4 py-3 text-sm">
                    {machine.loom_group ? (
                      <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs font-medium">{machine.loom_group}</span>
                    ) : (
                      <span className="text-gray-400 text-xs">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm">Automatic</td>
                  <td className="px-4 py-3 text-sm">Main Floor</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded text-xs ${
                      machine.status === 'running' ? 'bg-green-100 text-green-800' :
                      machine.status === 'stopped' ? 'bg-red-100 text-red-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>{machine.status.toUpperCase()}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button onClick={() => handleEdit(machine)} className="text-blue-600 hover:text-blue-800 text-sm">Edit</button>
                      <button onClick={() => handleDelete(machine)} className="text-red-600 hover:text-red-800 text-sm">Delete</button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" className="px-4 py-8 text-center text-gray-500">
                  {loading ? 'Loading...' : 'No machines found'}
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
