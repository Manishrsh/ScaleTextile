import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function ProductionMonitoringReport({ data, loading }) {
  const [filters, setFilters] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'all',
    status: 'all'
  });
  const [reportData, setReportData] = useState([]);
  const [stats, setStats] = useState({
    totalPicks: 0,
    totalFabric: 0,
    avgEfficiency: 0,
    totalRuns: 0,
    totalStops: 0,
    machinesRunning: 0
  });

  const looms = data.looms || [];

  useEffect(() => {
    // Process loom data for display
    const processed = looms.map((loom, idx) => ({
      id: loom._id || idx,
      machine: loom.loom_number,
      article: loom.article_id?.article_code || 'N/A',
      status: loom.status,
      efficiency: (loom.efficiency || 0).toFixed(1),
      picks: loom.current_picks || 0,
      fabricLength: ((loom.current_picks || 0) / 170).toFixed(1),
      weaver: loom.assigned_weaver_id?.name || 'Unassigned',
      rpm: Math.round(loom.rpm || 0)
    }));

    // Apply filters
    const filtered = processed.filter(item => {
      if (filters.status !== 'all' && item.status !== filters.status) return false;
      return true;
    });

    setReportData(filtered);

    // Calculate statistics
    const totalPicks = filtered.reduce((sum, l) => sum + l.picks, 0);
    const avgEfficiency = filtered.length > 0 
      ? (filtered.reduce((sum, l) => sum + parseFloat(l.efficiency), 0) / filtered.length).toFixed(1)
      : 0;
    const machinesRunning = filtered.filter(l => l.status === 'running').length;

    setStats({
      totalPicks,
      totalFabric: (totalPicks / 170).toFixed(1),
      avgEfficiency,
      totalRuns: filtered.length,
      totalStops: filtered.filter(l => l.status === 'stopped').length,
      machinesRunning
    });
  }, [looms, filters]);

  const exportCSV = () => {
    if (reportData.length === 0) {
      alert('No data to export');
      return;
    }

    const headers = ['Machine', 'Article', 'Status', 'Efficiency %', 'Total Picks', 'Fabric Length (m)', 'Weaver', 'RPM'];
    const rows = reportData.map(item => [
      item.machine,
      item.article,
      item.status,
      item.efficiency,
      item.picks,
      item.fabricLength,
      item.weaver,
      item.rpm
    ]);

    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `production-monitoring-report-${filters.date}.csv`;
    a.click();
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <h3 className="text-sm font-bold text-gray-700 mb-4">FILTERS</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
              <option value="all">All Shifts</option>
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Status</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters({...filters, status: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            >
              <option value="all">All Status</option>
              <option value="running">Running</option>
              <option value="stopped">Stopped</option>
              <option value="offline">Offline</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={exportCSV}
              className="w-full px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700"
            >
              Export CSV
            </button>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <StatBox label="Total Picks" value={stats.totalPicks.toLocaleString()} />
        <StatBox label="Fabric (m)" value={stats.totalFabric} />
        <StatBox label="Avg Efficiency" value={`${stats.avgEfficiency}%`} />
        <StatBox label="Machines" value={stats.totalRuns} />
        <StatBox label="Running" value={stats.machinesRunning} color="text-green-600" />
        <StatBox label="Stopped" value={stats.totalStops} color="text-red-600" />
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-900 text-white sticky top-0">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-bold">Machine</th>
                <th className="px-4 py-3 text-left text-xs font-bold">Article</th>
                <th className="px-4 py-3 text-center text-xs font-bold">Status</th>
                <th className="px-4 py-3 text-center text-xs font-bold">Efficiency %</th>
                <th className="px-4 py-3 text-right text-xs font-bold">Total Picks</th>
                <th className="px-4 py-3 text-right text-xs font-bold">Fabric (m)</th>
                <th className="px-4 py-3 text-left text-xs font-bold">Weaver</th>
                <th className="px-4 py-3 text-center text-xs font-bold">RPM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reportData.length > 0 ? (
                reportData.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-sm">{item.machine}</td>
                    <td className="px-4 py-3 text-sm">{item.article}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${
                        item.status === 'running' ? 'bg-green-100 text-green-800' :
                        item.status === 'stopped' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {item.status.toUpperCase()}
                      </span>
                    </td>
                    <td className={`px-4 py-3 text-center font-mono font-bold text-sm ${
                      parseFloat(item.efficiency) > 95 ? 'bg-green-100' :
                      parseFloat(item.efficiency) >= 90 ? 'bg-orange-100' :
                      'bg-red-100'
                    }`}>
                      {item.efficiency}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm">{item.picks.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-mono text-sm">{item.fabricLength}</td>
                    <td className="px-4 py-3 text-sm">{item.weaver}</td>
                    <td className="px-4 py-3 text-center font-mono text-sm">{item.rpm}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="px-4 py-8 text-center text-gray-500">
                    No data available for selected filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatBox({ label, value, color = 'text-slate-600' }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-3">
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className={`text-2xl font-bold font-mono ${color}`}>{value}</p>
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: 'rgb(29, 78, 216)' }}></div>
    </div>
  );
}

export default ProductionMonitoringReport;
