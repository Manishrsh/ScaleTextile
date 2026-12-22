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

  const reportDates = [...new Set(filteredList.map((item) => item.date).filter(Boolean))].sort();
  const weaversById = new Map();
  filteredList.forEach((item) => {
    const name = item.weaver_name || item.name || 'Unknown Weaver';
    const key = String(item.weaver_id ?? item.employee_id ?? name);
    const weaver = weaversById.get(key) || { name, employeeId: item.employee_id || '—', dailyEfficiencies: new Map() };
    const efficiency = Number(item.avg_weaver_efficiency ?? item.avg_efficiency ?? item.efficiency);
    if (item.date && Number.isFinite(efficiency)) {
      const values = weaver.dailyEfficiencies.get(item.date) || [];
      values.push(efficiency);
      weaver.dailyEfficiencies.set(item.date, values);
    }
    weaversById.set(key, weaver);
  });
  const weaverRows = [...weaversById.values()];
  const getEfficiency = (weaver) => Number(weaver.avg_weaver_efficiency ?? weaver.avg_efficiency ?? weaver.efficiency ?? 0);
  const overallAvg = filteredList.length > 0
    ? (filteredList.reduce((sum, w) => sum + getEfficiency(w), 0) / filteredList.length).toFixed(1)
    : '0.0';

  const exportCSV = () => {
    if (filteredList.length === 0) {
      alert('No data to export');
      return;
    }

    const headers = ['Weaver Name', 'Employee ID', ...reportDates];
    const rows = weaverRows.map((weaver) => [
      weaver.name,
      weaver.employeeId,
      ...reportDates.map((date) => {
        const values = weaver.dailyEfficiencies.get(date) || [];
        return values.length ? `${(values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)}%` : '—';
      }),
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
            <caption className="sr-only">Weaver names by row and efficiency by date column</caption>
            <thead className="bg-slate-900 text-white sticky top-0">
              <tr>
                <th scope="col" className="sticky left-0 z-10 min-w-48 bg-slate-900 px-4 py-3 font-semibold">Weaver Name</th>
                <th scope="col" className="min-w-32 px-4 py-3 font-semibold">Employee ID</th>
                {reportDates.map((date) => <th scope="col" key={date} className="min-w-28 px-4 py-3 text-right font-semibold">{date}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs">
              {weaverRows.length ? weaverRows.map((weaver) => (
                <tr key={`${weaver.employeeId}-${weaver.name}`} className="hover:bg-blue-50/50 transition-colors">
                  <th scope="row" className="sticky left-0 bg-white px-4 py-3 text-left font-sans text-sm font-bold text-gray-800">{weaver.name}</th>
                  <td className="px-4 py-3 text-gray-600">{weaver.employeeId}</td>
                  {reportDates.map((date) => {
                    const values = weaver.dailyEfficiencies.get(date) || [];
                    const efficiency = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
                    const color = efficiency == null ? 'text-slate-400' : efficiency >= 85 ? 'bg-emerald-100/70 text-emerald-900' : efficiency >= 70 ? 'bg-amber-100/70 text-amber-900' : 'bg-rose-100/70 text-rose-900';
                    return <td key={date} className={`px-4 py-3 text-right font-bold ${color}`}>{efficiency == null ? '—' : `${efficiency.toFixed(1)}%`}</td>;
                  })}
                </tr>
              )) : (
                <tr><td colSpan={reportDates.length + 2} className="px-4 py-8 text-center font-sans font-medium text-gray-500">No weaver data available for selected shift</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default WeaverEfficiencyReport;
