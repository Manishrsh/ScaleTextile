import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function EmployeeManagementScreen() {
  const [employees, setEmployees] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [loading, setLoading] = useState(false);
  const [systemRoles, setSystemRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [rolesError, setRolesError] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    role_id: '',
    type: 'weaver',
    phone: '',
    email: '',
    address: '',
    dob: '',
    gender: 'male',
    bank_name: '',
    account_number: '',
    ifsc: '',
    id_proof_type: 'Aadhar',
    id_proof_number: ''
  });

  useEffect(() => {
    fetchEmployees();
    fetchSystemRoles();
  }, []);

  const fetchEmployees = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/transactions/employees`, { withCredentials: true });
      setEmployees(response.data.employees || []);
    } catch (error) {
      console.error('Failed to fetch employees:', error);
    }
  };

  const fetchSystemRoles = async () => {
    try {
      setRolesLoading(true);
      setRolesError('');
      const response = await axios.get(`${API_URL}/api/transactions/employee-roles`, { withCredentials: true });
      setSystemRoles(response.data.roles || []);
    } catch (error) {
      console.error('Failed to fetch system roles:', error);
      setRolesError(error.response?.data?.error || 'Unable to load system roles.');
    } finally {
      setRolesLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      if (editingEmployee) {
        await axios.put(`${API_URL}/api/transactions/employees/${editingEmployee._id}`, formData, { withCredentials: true });
      } else {
        await axios.post(`${API_URL}/api/transactions/employees`, formData, { withCredentials: true });
      }
      await fetchEmployees();
      setShowForm(false);
      setEditingEmployee(null);
      setFormData({
        name: '',
        role_id: '',
        type: 'weaver',
        phone: '',
        email: '',
        address: '',
        dob: '',
        gender: 'male',
        bank_name: '',
        account_number: '',
        ifsc: '',
        id_proof_type: 'Aadhar',
        id_proof_number: ''
      });
    } catch (error) {
      console.error('Failed to save employee:', error);
      alert('Failed to save employee: ' + (error.response?.data?.error || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (emp) => {
    setEditingEmployee(emp);
    setFormData({
      name: emp.name,
      role_id: emp.role_id?.id ?? emp.role_id?._id ?? emp.role_id ?? '',
      type: emp.type,
      phone: emp.phone || '',
      email: emp.email || '',
      address: '',
      dob: '',
      gender: 'male',
      bank_name: '',
      account_number: '',
      ifsc: '',
      id_proof_type: 'Aadhar',
      id_proof_number: ''
    });
    setShowForm(true);
  };

  const handleDelete = async (emp) => {
    if (window.confirm(`Delete ${emp.name}?`)) {
      try {
        setLoading(true);
        await axios.delete(`${API_URL}/api/transactions/employees/${emp._id}`, { withCredentials: true });
        await fetchEmployees();
      } catch (error) {
        console.error('Failed to delete employee:', error);
        alert('Failed to delete employee');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Employee Management</h3>
        <button
          onClick={() => { 
            setShowForm(true); 
            setEditingEmployee(null); 
            setFormData({
              name: '',
              role_id: '',
              type: 'weaver',
              phone: '',
              email: '',
              address: '',
              dob: '',
              gender: 'male',
              bank_name: '',
              account_number: '',
              ifsc: '',
              id_proof_type: 'Aadhar',
              id_proof_number: ''
            });
          }}
          className="px-4 py-2 text-white rounded-md font-medium"
          style={{ backgroundColor: 'rgb(29, 78, 216)' }}
        >
          Add Employee
        </button>
      </div>

      {loading && <div className="text-center text-blue-600">Processing...</div>}

      {showForm && (
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h4 className="text-lg font-bold mb-4">{editingEmployee ? 'Edit Employee' : 'Add New Employee'}</h4>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input type="text" required value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Employee Type</label>
              <select value={formData.type} onChange={(e) => setFormData({...formData, type: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm">
                <option value="weaver">Weaver</option>
                <option value="supervisor">Supervisor</option>
                <option value="technician">Technician</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">System Role</label>
              <select required disabled={rolesLoading || systemRoles.length === 0} value={formData.role_id} onChange={(e) => setFormData({...formData, role_id: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm">
                <option value="">{rolesLoading ? 'Loading roles...' : 'Select a system role'}</option>
                {systemRoles.map((role) => <option key={role.id ?? role._id} value={role.id ?? role._id}>{role.name}</option>)}
              </select>
              {rolesError && <p className="mt-1 text-xs text-red-600">{rolesError}</p>}
              {!rolesLoading && !rolesError && systemRoles.length === 0 && <p className="mt-1 text-xs text-gray-500">No active system roles available.</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input type="tel" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date of Birth</label>
              <input type="date" value={formData.dob} onChange={(e) => setFormData({...formData, dob: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
              <select value={formData.gender} onChange={(e) => setFormData({...formData, gender: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm">
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
              <textarea value={formData.address} onChange={(e) => setFormData({...formData, address: e.target.value})} rows="2" className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"></textarea>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bank Name</label>
              <input type="text" value={formData.bank_name} onChange={(e) => setFormData({...formData, bank_name: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Account Number</label>
              <input type="text" value={formData.account_number} onChange={(e) => setFormData({...formData, account_number: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">IFSC Code</label>
              <input type="text" value={formData.ifsc} onChange={(e) => setFormData({...formData, ifsc: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">ID Proof Type</label>
              <select value={formData.id_proof_type} onChange={(e) => setFormData({...formData, id_proof_type: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm">
                <option value="Aadhar">Aadhar Card</option>
                <option value="PAN">PAN Card</option>
                <option value="Passport">Passport</option>
                <option value="DL">Driving License</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">ID Proof Number</label>
              <input type="text" value={formData.id_proof_number} onChange={(e) => setFormData({...formData, id_proof_number: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm" />
            </div>
            <div className="md:col-span-3 flex gap-2">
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
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">ID</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee Type</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">System Role</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Phone</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {employees.map((emp) => (
              <tr key={emp._id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-mono font-bold">{emp.id ?? emp._id}</td>
                <td className="px-4 py-3">{emp.name}</td>
                <td className="px-4 py-3">
                  <span className="px-2 py-1 rounded text-xs bg-blue-100 text-blue-800">{emp.type.toUpperCase()}</span>
                </td>
                <td className="px-4 py-3">{emp.role_id?.name || 'N/A'}</td>
                <td className="px-4 py-3 text-sm">{emp.phone || 'N/A'}</td>
                <td className="px-4 py-3 text-sm">{emp.email || 'N/A'}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button onClick={() => handleEdit(emp)} className="text-blue-600 hover:text-blue-800 text-sm">Edit</button>
                    <button onClick={() => handleDelete(emp)} className="text-red-600 hover:text-red-800 text-sm">Delete</button>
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

export default EmployeeManagementScreen;
