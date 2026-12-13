import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Trash } from '@phosphor-icons/react';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function ShiftManagementScreen() {
  const [shifts, setShifts] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    start_time: '',
    end_time: '',
    notes: ''
  });

  useEffect(() => {
    fetchShifts();
  }, []);

  const fetchShifts = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_URL}/api/settings`, { withCredentials: true });
      const settings = response.data.settings;
      if (settings?.shift_timings) {
        const shiftsArray = Object.entries(settings.shift_timings).map(([key, value]) => ({
          id: key,
          name: value.name || key.replace(/_/g, ' ').toUpperCase(),
          start_time: value.start,
          end_time: value.end,
          notes: value.notes || ''
        }));
        setShifts(shiftsArray);
      }
    } catch (error) {
      console.error('Failed to fetch shifts:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveShifts = async (updatedShifts) => {
    try {
      setLoading(true);
      const shift_timings = {};
      updatedShifts.forEach(shift => {
        shift_timings[shift.id] = {
          name: shift.name,
          start: shift.start_time,
          end: shift.end_time,
          notes: shift.notes
        };
      });
      
      await axios.put(`${API_URL}/api/settings`, { shift_timings }, { withCredentials: true });
    } catch (error) {
      console.error('Failed to save shifts:', error);
      alert('Failed to save shifts to backend');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    let updatedShifts;
    if (editingShift) {
      updatedShifts = shifts.map(s => s.id === editingShift.id ? { ...formData, id: editingShift.id } : s);
    } else {
      const newId = `shift_${Date.now()}`;
      updatedShifts = [...shifts, { ...formData, id: newId }];
    }
    setShifts(updatedShifts);
    await saveShifts(updatedShifts);
    setShowForm(false);
    setEditingShift(null);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this shift?')) {
      const updatedShifts = shifts.filter(s => s.id !== id);
      setShifts(updatedShifts);
      await saveShifts(updatedShifts);
    }
  };

  const handleEdit = (shift) => {
    setEditingShift(shift);
    setFormData(shift);
    setShowForm(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Shift Management</h3>
        <button
          onClick={() => { setShowForm(true); setEditingShift(null); setFormData({ name: '', start_time: '', end_time: '', notes: '' }); }}
          className="px-4 py-2 text-white rounded-md font-medium"
          style={{ backgroundColor: 'rgb(29, 78, 216)' }}
        >
          Add Shift
        </button>
      </div>

      {loading && <div className="text-center text-blue-600">Processing...</div>}

      {showForm && (
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h4 className="text-lg font-bold mb-4">{editingShift ? 'Edit Shift' : 'Add New Shift'}</h4>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Shift Name</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({...formData, name: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
            <div></div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Time</label>
              <input
                type="time"
                required
                value={formData.start_time}
                onChange={(e) => setFormData({...formData, start_time: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End Time</label>
              <input
                type="time"
                required
                value={formData.end_time}
                onChange={(e) => setFormData({...formData, end_time: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <textarea
                value={formData.notes}
                onChange={(e) => setFormData({...formData, notes: e.target.value})}
                rows="3"
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              ></textarea>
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
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Shift Name</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Start Time</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">End Time</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Notes</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {shifts.map((shift) => (
              <tr key={shift.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-bold">{shift.name}</td>
                <td className="px-4 py-3 font-mono">{shift.start_time}</td>
                <td className="px-4 py-3 font-mono">{shift.end_time}</td>
                <td className="px-4 py-3 text-sm">{shift.notes}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button onClick={() => handleEdit(shift)} className="text-blue-600 hover:text-blue-800 text-sm">Edit</button>
                    <button onClick={() => handleDelete(shift.id)} className="text-red-600 hover:text-red-800 text-sm">
                      <Trash size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default ShiftManagementScreen;
