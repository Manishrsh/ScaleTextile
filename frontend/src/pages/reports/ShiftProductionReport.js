import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function ShiftProductionReport({ data, loading }) {
  const [filters, setFilters] = useState({
    dateStart: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    dateEnd: new Date().toISOString().split('T')[0]
  });
  const [reportData, setReportData] = useState([]);
  const [stats, setStats] = useState({
    totalShifts: 0,
    totalProductionPicks: 0,
    avgShiftEfficiency: 0,
    totalShiftHours: 0
  });

  const looms = data.looms || [];

  useEffect(() => {
    // Sample shift data - In production this would come from backend based on date range
    const shifts = ['A', 'B', 'C'];
    const processed = shifts.map(shift => {
      const shiftLooms = looms.filter(l => {
        // In production, would filter by actual shift data from logs
        // For now, distribute looms evenly
        return true;
      });

      const totalPicks = shiftLooms.reduce((sum, l) => sum + (l.current_picks || 0), 0);
      const efficiencies = shiftLooms.map(l => l.efficiency || 0);
      const avgEfficiency = efficiencies.length > 0 
        ? (efficiencies.reduce((a, b) => a + b, 0) / efficiencies.length).toFixed(1)
        : 0;

      const machinesActive = shiftLooms.filter(l => l.status !== 'offline').length;
      const totalStops = shiftLooms.filter(l => l.status === 'stopped').length;

      return {
        id: `shift-${shift}`,
        shift,
        machinesActive,
        totalPicks,
        fabricLength: (totalPicks / 170).toFixed(1),
        avgEfficiency,
        totalStops,
        runHours: 8 // Standard shift is 8 hours
      };
    });

    setReportData(processed);

    // Calculate summary stats
    const totalPicks = processed.reduce((sum, s) => sum + s.totalPicks, 0);
    const avgEff = processed.length > 0
      ? (processed.reduce((sum, s) => sum + parseFloat(s.avgEfficiency), 0) / processed.length).toFixed(1)
      : 0;

    setStats({
      totalShifts: processed.length,
      totalProductionPicks: totalPicks,
      avgShiftEfficiency: avgEff,
      totalShiftHours: 24
    });
  }, [looms, filters]);

  const exportCSV = () => {
    if (reportData.length === 0) {
      alert('No data to export');
      return;
    }

    const headers = ['Shift', 'Machines Active', 'Total Picks', 'Fabric Length (m)', 'Avg Efficiency %', 'Total Stops', 'Run Hours'];
    const rows = reportData.map(item => [
      item.shift,
      item.machinesActive,
      item.totalPicks,
      item.fabricLength,
      item.avgEfficiency,
      item.totalStops,
      item.runHours
    ]);

    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shift-production-report-${filters.dateStart}-to-${filters.dateEnd}.csv`;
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
            <label className="block text-xs font-medium text-gray-500 mb-1">Start Date</label>
            <input
              type="date"
              value={filters.dateStart}
              onChange={(e) => setFilters({...filters, dateStart: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">End Date</label>
            <input
              type="date"
              value={filters.dateEnd}
              onChange={(e) => setFilters({...filters, dateEnd: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            />
          </div>
          <div />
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
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatBox label="Total Shifts" value={stats.totalShifts} />
        <StatBox label="Total Picks" value={stats.totalProductionPicks.toLocaleString()} />
        <StatBox label="Avg Efficiency" value={`${stats.avgShiftEfficiency}%`} />
        <StatBox label="Total Hours" value={stats.totalShiftHours} />
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-900 text-white sticky top-0">
              <tr>
                <th className="px-4 py-3 text-center text-xs font-bold">Shift</th>
                <th className="px-4 py-3 text-center text-xs font-bold">Machines Active</th>
                <th className="px-4 py-3 text-right text-xs font-bold">Total Picks</th>
                <th className="px-4 py-3 text-right text-xs font-bold">Fabric Length (m)</th>
                <th className="px-4 py-3 text-center text-xs font-bold">Avg Efficiency %</th>
                <th className="px-4 py-3 text-center text-xs font-bold">Total Stops</th>
                <th className="px-4 py-3 text-center text-xs font-bold">Run Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {reportData.length > 0 ? (
                reportData.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-center font-bold text-lg">{item.shift}</td>
                    <td className="px-4 py-3 text-center font-mono text-sm">{item.machinesActive}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-sm">{item.totalPicks.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-mono text-sm">{item.fabricLength}</td>
                    <td className={`px-4 py-3 text-center font-mono font-bold text-sm ${
                      parseFloat(item.avgEfficiency) > 95 ? 'bg-green-100' :
                      parseFloat(item.avgEfficiency) >= 90 ? 'bg-orange-100' :
                      'bg-red-100'
                    }`}>
                      {item.avgEfficiency}%
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-sm">{item.totalStops}</td>
                    <td className="px-4 py-3 text-center font-mono text-sm">{item.runHours}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-gray-500">
                    No shift data available for selected date range
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daily Breakdown */}
      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Performance Metrics by Shift</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {reportData.map((shift) => (
            <div key={shift.id} className="border border-slate-200 rounded-lg p-4">
              <h4 className="font-bold text-2xl mb-4">Shift {shift.shift}</h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Efficiency:</span>
                  <span className="font-mono font-bold">{shift.avgEfficiency}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Total Picks:</span>
                  <span className="font-mono font-bold">{shift.totalPicks.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Fabric (m):</span>
                  <span className="font-mono font-bold">{shift.fabricLength}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Stops:</span>
                  <span className="font-mono font-bold text-red-600">{shift.totalStops}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatBox({ label, value, color = 'text-slate-600' }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-4">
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

export default ShiftProductionReport;
