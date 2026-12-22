import React, { useState, useEffect } from 'react';
import axios from 'axios';
import LoadingScreen from '../../components/LoadingScreen';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function ShiftProductionReport({ loading }) {
  const [filters, setFilters] = useState({
    dateStart: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    dateEnd: new Date().toISOString().split('T')[0]
  });
  const [appliedFilters, setAppliedFilters] = useState({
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
  const [reportLoading, setReportLoading] = useState(false);

  useEffect(() => {
    const fetchShiftReport = async () => {
      setReportLoading(true);
      try {
        const response = await axios.get(
          `${API_URL}/api/reports/shift-production?start_date=${appliedFilters.dateStart}&end_date=${appliedFilters.dateEnd}`,
          { withCredentials: true }
        );
        const processed = (response.data.shift_report || []).map((shift) => ({
          id: `shift-${shift.shift}`,
          shift: shift.shift,
          machinesActive: shift.machines_active || 20,
          totalPicks: shift.total_picks || 0,
          fabricLength: shift.total_meters ? shift.total_meters.toFixed(1) : ((shift.total_picks || 0) / 170).toFixed(1),
          avgEfficiency: Number(shift.avg_efficiency || 0).toFixed(1),
          totalStops: shift.total_stops || 0,
          runHours: shift.run_hours || 0
        }));

        setReportData(processed);
        const totalPicks = processed.reduce((sum, shift) => sum + shift.totalPicks, 0);
        const avgEff = processed.length
          ? (processed.reduce((sum, shift) => sum + Number(shift.avgEfficiency), 0) / processed.length).toFixed(1)
          : '0.0';

        setStats({
          totalShifts: processed.length,
          totalProductionPicks: totalPicks,
          avgShiftEfficiency: avgEff,
          totalShiftHours: processed.reduce((sum, shift) => sum + shift.runHours, 0)
        });
      } catch (error) {
        console.error('Failed to fetch shift production report:', error);
        setReportData([]);
      } finally {
        setReportLoading(false);
      }
    };

    fetchShiftReport();
  }, [appliedFilters]);

  const handleApply = () => {
    if (!filters.dateStart || !filters.dateEnd || filters.dateStart > filters.dateEnd) return;
    setAppliedFilters({ ...filters });
  };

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
    a.download = `shift-production-report-${appliedFilters.dateStart}-to-${appliedFilters.dateEnd}.csv`;
    a.click();
  };

  if (loading || reportLoading) return <LoadingScreen label="Loading shift report..." />;

  return (
    <div className="analytics-page space-y-6">
      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm">
        <h3 className="text-sm font-bold text-gray-700 mb-3">FILTERS</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">From Date</label>
            <input
              type="date"
              value={filters.dateStart}
              max={filters.dateEnd}
              onChange={(e) => setFilters({ ...filters, dateStart: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-medium"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">To Date</label>
            <input
              type="date"
              value={filters.dateEnd}
              min={filters.dateStart}
              onChange={(e) => setFilters({...filters, dateEnd: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-medium"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={handleApply}
              disabled={reportLoading || !filters.dateStart || !filters.dateEnd || filters.dateStart > filters.dateEnd}
              className="w-full px-4 py-2 text-white bg-blue-600 rounded-md text-sm font-semibold hover:bg-blue-700 shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {reportLoading ? 'Loading...' : 'Apply Filter'}
            </button>
          </div>
          <div className="flex items-end">
            <button
              onClick={exportCSV}
              className="w-full px-4 py-2 bg-emerald-600 text-white rounded-md text-sm font-semibold hover:bg-emerald-700 shadow-sm"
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
        <StatBox label="Avg Efficiency" value={`${stats.avgShiftEfficiency}%`} color="text-purple-700" />
        <StatBox label="Total Hours" value={`${stats.totalShiftHours} h`} />
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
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
            <tbody className="divide-y divide-slate-200 font-mono text-xs">
              {reportData.length > 0 ? (
                reportData.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/50 transition-colors">
                    <td className="px-4 py-3 text-center font-bold text-sm text-blue-700">Shift {item.shift}</td>
                    <td className="px-4 py-3 text-center font-mono text-sm font-bold">{item.machinesActive}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-sm">{item.totalPicks.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-mono text-sm font-bold text-emerald-700">{item.fabricLength} m</td>
                    <td className={`px-4 py-3 text-center font-mono font-bold text-sm ${
                      parseFloat(item.avgEfficiency) > 85 ? 'bg-emerald-100/70 text-emerald-900' :
                      parseFloat(item.avgEfficiency) >= 70 ? 'bg-amber-100/70 text-amber-900' :
                      'bg-rose-100/70 text-rose-900'
                    }`}>
                      {item.avgEfficiency}%
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-sm text-rose-700 font-bold">{item.totalStops}</td>
                    <td className="px-4 py-3 text-center font-mono text-sm font-bold">{item.runHours} h</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-gray-500 font-medium font-sans">
                    No shift data available for selected date range
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Shift Cards */}
      <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-sm">
        <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Shift Performance Overview</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {reportData.map((shift) => (
            <div key={shift.id} className="border border-slate-200 rounded-xl p-4 shadow-xs bg-slate-50/50">
              <h4 className="font-bold text-xl mb-3 text-blue-700">Shift {shift.shift}</h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600 font-medium">Avg Efficiency:</span>
                  <span className="font-mono font-bold text-emerald-700">{shift.avgEfficiency}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 font-medium">Total Picks:</span>
                  <span className="font-mono font-bold">{shift.totalPicks.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 font-medium">Fabric (m):</span>
                  <span className="font-mono font-bold text-blue-800">{shift.fabricLength} m</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 font-medium">Stops:</span>
                  <span className="font-mono font-bold text-rose-600">{shift.totalStops}</span>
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
    <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-xs">
      <p className="text-xs text-gray-500 mb-1 font-medium">{label}</p>
      <p className={`text-2xl font-bold font-mono ${color}`}>{value}</p>
    </div>
  );
}

export default ShiftProductionReport;
