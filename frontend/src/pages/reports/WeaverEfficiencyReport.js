import React, { useState, useEffect } from 'react';
import axios from 'axios';
import LoadingScreen from '../../components/LoadingScreen';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function WeaverEfficiencyReport({ data, loading: parentLoading }) {
  const today = new Date().toISOString().split('T')[0];
  const defaultStartDate = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const [filters, setFilters] = useState({ startDate: defaultStartDate, endDate: today, shift: 'all' });
  const [appliedFilters, setAppliedFilters] = useState({ startDate: defaultStartDate, endDate: today, shift: 'all' });
  const [weaverList, setWeaverList] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchWeaverReport = async () => {
      setLoading(true);
      try {
        const response = await axios.get(
          `${API_URL}/api/reports/weaver?start_date=${appliedFilters.startDate}&end_date=${appliedFilters.endDate}&shift=${appliedFilters.shift}`,
          { withCredentials: true }
        );
        const list = response.data.weaver_report || [];
        setWeaverList(list);
      } catch (err) {
        console.error('Failed to fetch weaver report:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchWeaverReport();
  }, [appliedFilters]);

  const handleApply = () => {
    if (filters.startDate > filters.endDate) return;
    setAppliedFilters({ ...filters });
  };

  const filteredList = appliedFilters.shift === 'all'
    ? weaverList 
    : weaverList.filter(w => w.shift === appliedFilters.shift);

  const getEfficiency = (weaver) => Number(weaver.avg_efficiency ?? weaver.efficiency ?? 0);
  const getStops = (weaver) => Number(weaver.total_stops ?? weaver.stops ?? 0);
  const getRunHours = (weaver) => Number(weaver.run_hours ?? (Number(weaver.total_runningtime || 0) / 3600));
  const overallAvg = filteredList.length > 0
    ? (filteredList.reduce((sum, w) => sum + getEfficiency(w), 0) / filteredList.length).toFixed(1)
    : '0.0';

  const exportCSV = () => {
    if (filteredList.length === 0) {
      alert('No data to export');
      return;
    }

    const headers = ['Date', 'Weaver Name', 'Employee ID', 'Loom Number', 'Shift', 'Efficiency %', 'Total Picks', 'Meters (m)', 'Stops', 'Run Hours'];
    const rows = filteredList.map(w => [
      w.date,
      w.weaver_name || w.name,
      w.employee_id,
      w.loom_number || w.loom_count,
      w.shift,
      `${getEfficiency(w)}%`,
      w.total_picks,
      w.total_meters,
      getStops(w),
      getRunHours(w).toFixed(1)
    ]);

    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weaver-efficiency-${appliedFilters.startDate}-to-${appliedFilters.endDate}.csv`;
    a.click();
  };

  if (loading || parentLoading) return <LoadingScreen label="Loading weaver report..." />;

  return (
    <div className="analytics-page space-y-6">
      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm">
        <h3 className="text-sm font-bold text-gray-700 mb-3">FILTERS</h3>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">From Date</label>
            <input
              type="date"
              value={filters.startDate}
              max={filters.endDate}
              onChange={(e) => setFilters({...filters, startDate: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-medium"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">To Date</label>
            <input
              type="date"
              value={filters.endDate}
              min={filters.startDate}
              onChange={(e) => setFilters({...filters, endDate: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-medium"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Shift</label>
            <select
              value={filters.shift}
              onChange={(e) => setFilters({...filters, shift: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-medium"
            >
              <option value="all">All Shifts</option>
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={handleApply}
              disabled={loading || !filters.startDate || !filters.endDate || filters.startDate > filters.endDate}
              className="w-full px-4 py-2 text-white bg-blue-600 rounded-md text-sm font-semibold hover:bg-blue-700 shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Loading...' : 'Apply Filter'}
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

      {/* Week Display Info */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-200 p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-600 font-medium">WEAVER PERFORMANCE REPORT</p>
            <p className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>
              Active Shifts Summary ({filteredList.length} Weavers)
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-600 font-medium">OVERALL AVG EFFICIENCY</p>
            <p className="text-3xl font-bold font-mono text-emerald-700">{overallAvg}%</p>
          </div>
        </div>
      </div>

      {/* Efficiency Grid */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-white sticky top-0">
              <tr>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Weaver Name</th>
                <th className="px-4 py-3 font-semibold">Employee ID</th>
                <th className="px-4 py-3 font-semibold">Looms</th>
                <th className="px-4 py-3 font-semibold text-center">Shift</th>
                <th className="px-4 py-3 font-semibold text-center">Efficiency %</th>
                <th className="px-4 py-3 font-semibold text-right">Total Picks</th>
                <th className="px-4 py-3 font-semibold text-right">Meters (m)</th>
                <th className="px-4 py-3 font-semibold text-center">Stops</th>
                <th className="px-4 py-3 font-semibold text-center">Run Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs">
              {filteredList.length > 0 ? (
                filteredList.map((w, idx) => (
                  <tr key={idx} className="hover:bg-blue-50/50 transition-colors">
                    <td className="px-4 py-3 text-gray-600">{w.date}</td>
                    <td className="px-4 py-3 font-sans font-bold text-gray-800 text-sm">{w.weaver_name || w.name}</td>
                    <td className="px-4 py-3 text-gray-600">{w.employee_id}</td>
                    <td className="px-4 py-3 font-bold text-blue-700">{w.loom_number || w.loom_count || w.total_assigned_loom_count || '—'}</td>
                    <td className="px-4 py-3 text-center font-bold text-blue-800">{w.shift}</td>
                    <td className={`px-4 py-3 text-center font-bold text-sm ${
                      getEfficiency(w) > 85 ? 'bg-emerald-100/70 text-emerald-900' :
                      getEfficiency(w) >= 70 ? 'bg-amber-100/70 text-amber-900' :
                      'bg-rose-100/70 text-rose-900'
                    }`}>
                      {getEfficiency(w)}%
                    </td>
                    <td className="px-4 py-3 text-right font-bold">{w.total_picks ? w.total_picks.toLocaleString() : 0}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">{w.total_meters || 0} m</td>
                    <td className="px-4 py-3 text-center font-bold text-rose-600">{getStops(w)}</td>
                    <td className="px-4 py-3 text-center font-bold">{getRunHours(w).toFixed(1)} h</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="9" className="px-4 py-8 text-center text-gray-500 font-medium font-sans">
                    No weaver data available for selected shift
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

export default WeaverEfficiencyReport;
