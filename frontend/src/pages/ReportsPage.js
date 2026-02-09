import React, { useState } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function ReportsPage() {
  const [activeReport, setActiveReport] = useState('machine');
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dateRange, setDateRange] = useState({
    start_date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0]
  });

  const reports = [
    { id: 'employee', name: 'Employee Report', endpoint: '/api/reports/employee' },
    { id: 'machine', name: 'Machine Report', endpoint: '/api/reports/machine' },
    { id: 'power', name: 'Power Report', endpoint: '/api/reports/power' },
    { id: 'production', name: 'Production Report', endpoint: '/api/reports/production' },
    { id: 'long-stops', name: 'Long Stops Report', endpoint: '/api/reports/long-stops' }
  ];

  const generateReport = async () => {
    setLoading(true);
    try {
      const report = reports.find(r => r.id === activeReport);
      const response = await axios.get(
        `${API_URL}${report.endpoint}?start_date=${dateRange.start_date}&end_date=${dateRange.end_date}`,
        { withCredentials: true }
      );
      setReportData(response.data);
    } catch (error) {
      console.error('Failed to generate report:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="bg-white rounded-lg border border-slate-200 p-6 mb-6">
        <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Report Configuration</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Report Type</label>
            <select
              value={activeReport}
              onChange={(e) => setActiveReport(e.target.value)}
              className=\"w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500\"
            >
              {reports.map(report => (
                <option key={report.id} value={report.id}>{report.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Start Date</label>
            <input
              type="date"
              value={dateRange.start_date}
              onChange={(e) => setDateRange({ ...dateRange, start_date: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">End Date</label>
            <input
              type="date"
              value={dateRange.end_date}
              onChange={(e) => setDateRange({ ...dateRange, end_date: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <div className="mt-4 flex gap-4">
          <button
            onClick={generateReport}
            disabled={loading}
            className="px-6 py-2 text-white rounded-md font-medium disabled:opacity-50"
            style={{ backgroundColor: 'rgb(29, 78, 216)' }}
          >
            {loading ? 'Generating...' : 'Generate Report'}
          </button>
          {reportData && (
            <button
              onClick={() => alert('Export functionality - Coming soon')}
              className="px-6 py-2 bg-green-600 text-white rounded-md font-medium"
            >
              Export PDF
            </button>
          )}
        </div>
      </div>

      {reportData && (
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>
            {reports.find(r => r.id === activeReport)?.name}
          </h3>
          <ReportContent type={activeReport} data={reportData} />
        </div>
      )}
    </div>
  );
}

function ReportContent({ type, data }) {
  if (type === 'machine') {
    const report = data.machine_report || [];
    return (
      <table className="w-full">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Loom</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Running (min)</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Stopped (min)</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Efficiency</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total Picks</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {report.map((item, idx) => (
            <tr key={idx}>
              <td className="px-6 py-4 font-mono font-bold">{item.loom_number}</td>
              <td className="px-6 py-4 font-mono">{item.running_minutes}</td>
              <td className="px-6 py-4 font-mono">{item.stopped_minutes}</td>
              <td className="px-6 py-4 font-mono font-bold">{item.efficiency}%</td>
              <td className="px-6 py-4 font-mono">{item.total_picks.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (type === 'power') {
    const report = data.power_report || [];
    return (
      <table className="w-full">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total kWh</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {report.map((item, idx) => (
            <tr key={idx}>
              <td className="px-6 py-4 font-mono">{item._id}</td>
              <td className="px-6 py-4 font-mono font-bold">{item.total_kwh.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (type === 'production') {
    const report = data.production_report || [];
    return (
      <table className="w-full">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Shift</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total Picks</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Avg Efficiency</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {report.map((item, idx) => (
            <tr key={idx}>
              <td className="px-6 py-4 font-mono">{item._id.date}</td>
              <td className="px-6 py-4 font-mono">{item._id.shift}</td>
              <td className="px-6 py-4 font-mono font-bold">{item.total_picks.toLocaleString()}</td>
              <td className="px-6 py-4 font-mono">{item.avg_efficiency.toFixed(2)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return <p className="text-gray-500">Report data format not yet implemented for this type</p>;
}

export default ReportsPage;
