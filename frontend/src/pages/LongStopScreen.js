import React, { useState, useEffect } from 'react';
import axios from 'axios';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import LoadingScreen from '../components/LoadingScreen';

echarts.use([BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function LongStopScreen() {
  const today = new Date().toISOString().split('T')[0];
  const defaultStartDate = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const [filters, setFilters] = useState({ startDate: defaultStartDate, endDate: today, shift: 'all', minDuration: 5 });
  const [appliedFilters, setAppliedFilters] = useState({ startDate: defaultStartDate, endDate: today, shift: 'all', minDuration: 5 });
  const [stops, setStops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    fetchData(appliedFilters);
  }, [appliedFilters]);

  const handleApply = () => {
    if (filters.startDate > filters.endDate) return;
    setCurrentPage(1);
    setAppliedFilters({ ...filters });
  };

  const fetchData = async (activeFilters = appliedFilters) => {
    setLoading(true);
    setError('');
    try {
      const response = await axios.get(
        `${API_URL}/api/analytics/long-stops?start_date=${activeFilters.startDate}&end_date=${activeFilters.endDate}&shift=${activeFilters.shift}`,
        { withCredentials: true }
      );
      setStops(response.data.long_stops || []);
    } catch (requestError) {
      console.error('Failed to fetch long stops:', requestError);
      setError(requestError.response?.data?.error || 'Unable to load long stop analytics.');
      setStops([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredStops = stops
    .filter(stop => (stop.duration_minutes || 0) >= (appliedFilters.minDuration || 0))
    .sort((a, b) => (b.duration_minutes || 0) - (a.duration_minutes || 0));
  const totalPages = Math.max(1, Math.ceil(filteredStops.length / pageSize));
  const pageStart = (currentPage - 1) * pageSize;
  const pageStops = filteredStops.slice(pageStart, pageStart + pageSize);

  // Group by machine for chart
  const machineStops = {};
  filteredStops.forEach(stop => {
    const machine = stop.loom_number || stop.loom_id?.loom_number || `L-${stop.machine}`;
    machineStops[machine] = (machineStops[machine] || 0) + (stop.duration_minutes || 0);
  });

  const chartData = Object.entries(machineStops)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  const chartOption = {
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: chartData.map(d => d[0]) },
    yAxis: { type: 'value', name: 'Minutes' },
    series: [{
      type: 'bar',
      data: chartData.map(d => d[1]),
      itemStyle: { color: '#ef4444' }
    }]
  };

  const exportCSV = () => {
    const headers = ['Machine', 'Date', 'Shift', 'Stop Start', 'Stop End', 'Duration (min)', 'Reason'];
    const rows = filteredStops.map(s => [
      s.loom_number || s.loom_id?.loom_number || `L-${s.machine}`,
      s.date || 'N/A',
      s.shift || 'A',
      s.start_time || 'N/A',
      s.end_time || 'N/A',
      s.duration_minutes || 0,
      s.reason || 'Warp Break / Mechanical'
    ]);
    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `long-stops-${appliedFilters.startDate}-to-${appliedFilters.endDate}.csv`;
    a.click();
  };

  if (loading) return <LoadingScreen label="Loading long stops..." />;

  return (
    <div className="space-y-6">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</div>}
      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">From Date</label>
            <input
              type="date"
              value={filters.startDate}
              max={filters.endDate}
              onChange={(e) => setFilters({...filters, startDate: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">To Date</label>
            <input
              type="date"
              value={filters.endDate}
              min={filters.startDate}
              onChange={(e) => setFilters({...filters, endDate: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Shift</label>
            <select
              value={filters.shift}
              onChange={(e) => setFilters({...filters, shift: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Shifts</option>
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Min Duration (minutes)</label>
            <input
              type="number"
              value={filters.minDuration}
              onChange={(e) => setFilters({...filters, minDuration: parseInt(e.target.value) || 0})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <button
              onClick={handleApply}
              disabled={!filters.startDate || !filters.endDate || filters.startDate > filters.endDate}
              className="w-full px-4 py-2 text-white font-medium rounded-md text-sm shadow-sm transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 flex items-center justify-center gap-2"
              style={{ backgroundColor: 'rgb(29, 78, 216)' }}
            >
              Apply Filter
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500 mb-1 font-medium">Total Long Stops</p>
          <p className="text-3xl font-bold font-mono" style={{ color: 'rgb(29, 78, 216)' }}>{filteredStops.length}</p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500 mb-1 font-medium">Total Duration</p>
          <p className="text-3xl font-bold font-mono text-red-600">{filteredStops.reduce((sum, s) => sum + (s.duration_minutes || 0), 0)}m</p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500 mb-1 font-medium">Avg Duration</p>
          <p className="text-3xl font-bold font-mono text-orange-600">
            {filteredStops.length > 0 ? Math.round(filteredStops.reduce((sum, s) => sum + (s.duration_minutes || 0), 0) / filteredStops.length) : 0}m
          </p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm">
          <p className="text-xs text-gray-500 mb-1 font-medium">Worst Machine</p>
          <p className="text-2xl font-bold font-mono text-red-600">{chartData[0]?.[0] || 'N/A'}</p>
        </div>
      </div>

      {/* Export Buttons */}
      <div className="flex justify-end gap-2">
        <button onClick={exportCSV} className="px-4 py-2 bg-emerald-600 text-white rounded-md text-sm font-semibold shadow-sm hover:bg-emerald-700">Export CSV</button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold text-gray-700">Loom</th>
                <th className="px-4 py-3 font-semibold text-gray-700">Date</th>
                <th className="px-4 py-3 font-semibold text-gray-700">Shift</th>
                <th className="px-4 py-3 font-semibold text-gray-700">Stop Start</th>
                <th className="px-4 py-3 font-semibold text-gray-700">Stop End</th>
                <th className="px-4 py-3 font-semibold text-gray-700">Duration</th>
                <th className="px-4 py-3 font-semibold text-gray-700">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs">
              {filteredStops.length === 0 ? (
                <tr><td colSpan="7" className="py-6 text-center text-gray-500">{error ? 'Unable to load stop records.' : 'No long stops match the selected filters.'}</td></tr>
              ) : pageStops.map((stop, idx) => {
                const isWorst = pageStart + idx < 3;
                return (
                  <tr key={pageStart + idx} className={`hover:bg-blue-50 ${isWorst ? 'bg-red-50/50' : ''}`}>
                    <td className="px-4 py-3 font-bold text-blue-600">{stop.loom_number || stop.loom_id?.loom_number || `L-${stop.machine}`}</td>
                    <td className="px-4 py-3 text-gray-800">{stop.date}</td>
                    <td className="px-4 py-3">{stop.shift}</td>
                    <td className="px-4 py-3">{stop.start_time}</td>
                    <td className="px-4 py-3">{stop.end_time}</td>
                    <td className="px-4 py-3 font-bold text-red-600">{stop.duration_minutes || 0} mins</td>
                    <td className="px-4 py-3 font-sans font-medium text-gray-700">{stop.reason || 'Warp Break / Mechanical'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
          <p className="text-sm text-slate-600" aria-live="polite">
            Showing {filteredStops.length === 0 ? 0 : pageStart + 1}–{Math.min(pageStart + pageSize, filteredStops.length)} of {filteredStops.length} stops
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              Rows per page
              <select
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setCurrentPage(1);
                }}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </label>
            <span className="min-w-24 text-center text-sm text-slate-600" aria-label={`Page ${currentPage} of ${totalPages}`}>
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={currentPage === 1}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
              disabled={currentPage >= totalPages}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-sm">
        <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Top 10 Machines by Long Stop Minutes</h3>
        <ReactEChartsCore echarts={echarts} option={chartOption} style={{ height: 300 }} />
      </div>
    </div>
  );
}

export default LongStopScreen;
