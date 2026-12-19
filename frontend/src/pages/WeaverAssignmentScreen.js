import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import LoadingScreen from '../components/LoadingScreen';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function WeaverAssignmentScreen() {
  const [filters, setFilters] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'A'
  });
  const [appliedFilters, setAppliedFilters] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'A'
  });
  const [looms, setLooms] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [assignments, setAssignments] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const fetchData = useCallback(async (activeFilters = appliedFilters) => {
    try {
      setLoading(true);
      const [loomsRes, employeesRes] = await Promise.all([
        axios.get(`${API_URL}/api/looms`, { params: activeFilters, withCredentials: true }),
        axios.get(`${API_URL}/api/transactions/employees`, { withCredentials: true })
      ]);
      setLooms(loomsRes.data.looms || []);
      setEmployees(employeesRes.data.employees || []);
      
      // Initialize assignments from current loom assignments
      const currentAssignments = {};
      (loomsRes.data.looms || []).forEach(loom => {
        if (loom.assigned_weaver_id?._id) {
          currentAssignments[loom._id] = loom.assigned_weaver_id._id;
        }
      });
      setAssignments(currentAssignments);
    } catch (error) {
      console.error('Failed to fetch data:', error);
      setMessage('❌ Failed to load data: ' + (error.response?.data?.error || error.message));
    } finally {
      setLoading(false);
    }
  }, [appliedFilters]);

  useEffect(() => {
    fetchData(appliedFilters);
  }, [fetchData, appliedFilters]);

  const handleApply = () => {
    setAppliedFilters({ ...filters });
  };

  const handleAssignment = (loomId, employeeId) => {
    // Check for duplicate assignment
    const isDuplicate = Object.values(assignments)
      .filter((id, idx) => id === employeeId && Object.keys(assignments)[idx] !== loomId)
      .length > 0;
    
    if (isDuplicate && employeeId) {
      alert(`⚠️ Warning: This weaver is already assigned to another machine in this shift!`);
    }
    setAssignments({...assignments, [loomId]: employeeId});
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setMessage('');
      
      // Build assignments array excluding empty assignments
      const assignmentsToSave = Object.entries(assignments)
        .filter(([_, employeeId]) => employeeId)
        .map(([loomId, employeeId]) => ({ loom_id: loomId, weaver_id: employeeId }));

      if (assignmentsToSave.length === 0) {
        setMessage('⚠️ No weaver assignments to save');
        setSaving(false);
        return;
      }

      // Save all assignments in parallel
      const savePromises = assignmentsToSave.map(assignment =>
        axios.post(`${API_URL}/api/transactions/weaver-loom-mapping`, assignment, { 
          withCredentials: true 
        })
      );

      const results = await Promise.all(savePromises);
      
      setMessage(`✅ Successfully saved ${results.length} weaver assignment(s)`);
      
      // Refresh data after successful save
      setTimeout(() => {
        fetchData();
        setMessage('');
      }, 1500);
    } catch (error) {
      console.error('Failed to save assignments:', error);
      setMessage('❌ Failed to save assignments: ' + (error.response?.data?.error || error.message));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Message */}
      {message && (
        <div className={`p-4 rounded-lg ${message.includes('✅') ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
          {message}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Date</label>
            <input
              type="date"
              value={filters.date}
              onChange={(e) => setFilters({...filters, date: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
              disabled={saving}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Shift</label>
            <select
              value={filters.shift}
              onChange={(e) => setFilters({...filters, shift: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
              disabled={saving}
            >
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleApply}
            disabled={loading || saving}
            className="w-full px-4 py-2 text-white font-medium rounded-md text-sm shadow-sm transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            style={{ backgroundColor: 'rgb(29, 78, 216)' }}
          >
            {loading ? 'Loading...' : 'Apply Filter'}
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        {loading ? (
          <LoadingScreen label="Loading assignments..." />
        ) : (
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Machine</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Current Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Current Weaver</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assign Weaver</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {looms.length === 0 ? (
                <tr>
                  <td colSpan="4" className="px-4 py-8 text-center text-gray-500">No looms available</td>
                </tr>
              ) : (
                looms.map((loom) => (
                  <tr key={loom._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold">{loom.loom_number}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${
                        loom.status === 'running' ? 'bg-green-100 text-green-800' : 
                        loom.status === 'stopped' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>{loom.status.toUpperCase()}</span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {loom.assigned_weaver_id?.name ? (
                        <span className="text-gray-700">{loom.assigned_weaver_id.name} ({loom.assigned_weaver_id.employee_id})</span>
                      ) : (
                        <span className="text-gray-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={assignments[loom._id] || ''}
                        onChange={(e) => handleAssignment(loom._id, e.target.value)}
                        className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        disabled={saving}
                      >
                        <option value="">Unassigned</option>
                        {employees.filter(e => e.type === 'weaver').map(emp => (
                          <option key={emp._id} value={emp._id}>{emp.name} ({emp.employee_id})</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-500">
          {Object.values(assignments).filter(Boolean).length} weaver assignment(s) pending
        </p>
        <button
          onClick={handleSave}
          disabled={saving || Object.values(assignments).filter(Boolean).length === 0}
          className="px-6 py-2 text-white rounded-md font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ 
            backgroundColor: saving || Object.values(assignments).filter(Boolean).length === 0 ? '#ccc' : 'rgb(29, 78, 216)' 
          }}
        >
          {saving ? 'Saving...' : 'Save Assignments'}
        </button>
      </div>
    </div>
  );
}

export default WeaverAssignmentScreen;
