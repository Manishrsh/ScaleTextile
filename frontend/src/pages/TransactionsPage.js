import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function TransactionsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname.replace(/\/+$/, '');
  const activeTab = pathname.endsWith('/mapping-view')
    ? 'mapping'
    : pathname.endsWith('/attendance-view') || pathname.endsWith('/transactions/attendance')
      ? 'attendance'
      : 'employees';
  const [employees, setEmployees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [mappings, setMappings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        if (activeTab === 'employees') {
          const response = await axios.get(`${API_URL}/api/transactions/employees`, { withCredentials: true });
          setEmployees(response.data.employees || []);
        } else if (activeTab === 'attendance') {
          const response = await axios.get(`${API_URL}/api/transactions/attendance`, { withCredentials: true });
          setAttendance(response.data.attendance || []);
        } else {
          const response = await axios.get(`${API_URL}/api/transactions/weaver-loom-mapping`, { withCredentials: true });
          setMappings(response.data.mappings || []);
        }
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [activeTab]);

  return (
    <div>
      <nav aria-label="Transaction pages" className="mb-6 flex flex-wrap gap-3">
        {[
          { id: 'employees', label: 'Employees', path: '/transactions/employees-view' },
          { id: 'attendance', label: 'Attendance', path: '/transactions/attendance-view' },
          { id: 'mapping', label: 'Weaver–loom mapping', path: '/transactions/mapping-view' },
        ].map((page) => (
          <button
            key={page.id}
            type="button"
            aria-current={activeTab === page.id ? 'page' : undefined}
            onClick={() => navigate(page.path)}
            className={`rounded-md border px-6 py-2 text-sm font-medium transition-colors ${activeTab === page.id ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-200 bg-white text-gray-700 hover:bg-slate-50'}`}
          >
            {page.label}
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: 'rgb(29, 78, 216)' }}></div></div>
      ) : activeTab === 'employees' ? (
        <EmployeesTable employees={employees} />
      ) : activeTab === 'attendance' ? (
        <AttendanceTable attendance={attendance} />
      ) : (
        <MappingTable mappings={mappings} />
      )}
    </div>
  );
}

function EmployeesTable({ employees }) {
  if (employees.length === 0) {
    return <div className="bg-white rounded-lg border p-8 text-center text-gray-500">No employees found</div>;
  }

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee ID</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Shift</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Phone</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {employees.map((emp) => (
              <tr key={emp._id} className="hover:bg-slate-50">
                <td className="px-6 py-4 font-mono font-bold">{emp.employee_id}</td>
                <td className="px-6 py-4">{emp.name}</td>
                <td className="px-6 py-4">
                  <span className={`px-3 py-1 rounded-full text-xs ${
                    emp.type === 'weaver' ? 'bg-blue-100 text-blue-800' :
                    emp.type === 'supervisor' ? 'bg-purple-100 text-purple-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>{emp.type.toUpperCase()}</span>
                </td>
                <td className="px-6 py-4 font-mono">{emp.shift || 'N/A'}</td>
                <td className="px-6 py-4">{emp.phone || 'N/A'}</td>
                <td className="px-6 py-4">
                  <span className={`px-3 py-1 rounded-full text-xs ${
                    emp.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                  }`}>{emp.is_active ? 'ACTIVE' : 'INACTIVE'}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AttendanceTable({ attendance }) {
  if (attendance.length === 0) {
    return <div className="bg-white rounded-lg border p-8 text-center text-gray-500">No attendance records for today</div>;
  }

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Punch In</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Punch Out</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total Hours</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assigned Loom</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Shift</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {attendance.map((att) => (
              <tr key={att._id} className="hover:bg-slate-50">
                <td className="px-6 py-4">{att.employee_id?.name || 'N/A'}</td>
                <td className="px-6 py-4 font-mono">{att.punch_in ? new Date(att.punch_in).toLocaleTimeString() : 'N/A'}</td>
                <td className="px-6 py-4 font-mono">{att.punch_out ? new Date(att.punch_out).toLocaleTimeString() : 'N/A'}</td>
                <td className="px-6 py-4 font-mono font-bold">{att.total_hours ? `${att.total_hours.toFixed(2)}h` : 'N/A'}</td>
                <td className="px-6 py-4 font-mono">{att.assigned_loom_id?.loom_number || 'N/A'}</td>
                <td className="px-6 py-4 font-mono">{att.shift || 'N/A'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MappingTable({ mappings }) {
  if (mappings.length === 0) {
    return <div className="bg-white rounded-lg border p-8 text-center text-gray-500">No weaver-loom mappings found</div>;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {mappings.map((mapping) => (
        <div key={mapping._id} className="bg-white rounded-lg border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="font-mono font-bold text-lg" style={{ color: 'rgb(29, 78, 216)' }}>{mapping.loom_number}</div>
            <div className={`w-3 h-3 rounded-full ${
              mapping.status === 'running' ? 'bg-green-500' :
              mapping.status === 'stopped' ? 'bg-red-500' : 'bg-gray-400'
            }`}></div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Weaver:</span>
              <span className="font-medium">{mapping.assigned_weaver_id?.name || 'Unassigned'}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Employee ID:</span>
              <span className="font-mono">{mapping.assigned_weaver_id?.employee_id || 'N/A'}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">RPM:</span>
              <span className="font-mono font-bold">{Math.round(mapping.rpm)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Efficiency:</span>
              <span className="font-mono font-bold">{Math.round(mapping.efficiency)}%</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default TransactionsPage;
