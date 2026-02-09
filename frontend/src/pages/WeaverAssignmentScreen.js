import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function WeaverAssignmentScreen() {
  const [filters, setFilters] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'A'
  });
  const [looms, setLooms] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [assignments, setAssignments] = useState({});

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [loomsRes, employeesRes] = await Promise.all([
        axios.get(`${API_URL}/api/looms`, { withCredentials: true }),
        axios.get(`${API_URL}/api/transactions/employees`, { withCredentials: true })
      ]);
      setLooms(loomsRes.data.looms || []);
      setEmployees(employeesRes.data.employees || []);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    }
  };

  const handleAssignment = (loomId, employeeId) => {
    // Check for duplicate assignment
    const isDuplicate = Object.values(assignments).filter(id => id === employeeId).length > 0;
    if (isDuplicate && employeeId) {
      alert(`⚠️ Warning: This weaver is already assigned to another machine in ${filters.shift} shift!`);
    }
    setAssignments({...assignments, [loomId]: employeeId});
  };

  const handleSave = () => {
    alert('Assignment saved! Backend integration needed.');
  };

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Date</label>
            <input
              type="date"
              value={filters.date}
              onChange={(e) => setFilters({...filters, date: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Shift</label>
            <select
              value={filters.shift}
              onChange={(e) => setFilters({...filters, shift: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            >
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Machine</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Current Status</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assign Weaver</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {looms.map((loom) => (
              <tr key={loom._id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-mono font-bold">{loom.loom_number}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded text-xs ${
                    loom.status === 'running' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                  }`}>{loom.status.toUpperCase()}</span>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={assignments[loom._id] || loom.assigned_weaver_id?._id || ''}
                    onChange={(e) => handleAssignment(loom._id, e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-md text-sm"
                  >
                    <option value="">Unassigned</option>
                    {employees.filter(e => e.type === 'weaver').map(emp => (
                      <option key={emp._id} value={emp._id}>{emp.name} ({emp.employee_id})</option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleSave}
          className="px-6 py-2 text-white rounded-md font-medium"
          style={{ backgroundColor: 'rgb(29, 78, 216)' }}
        >
          Save Assignments
        </button>
      </div>
    </div>
  );
}

export default WeaverAssignmentScreen;
