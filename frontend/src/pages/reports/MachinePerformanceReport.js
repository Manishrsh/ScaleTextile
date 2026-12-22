import React, { useState, useEffect } from 'react';
import axios from 'axios';
import LoadingScreen from '../../components/LoadingScreen';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function MachinePerformanceReport({ data, loading: parentLoading }) {
  const today = new Date().toISOString().split('T')[0];
  const defaultStartDate = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const [filters, setFilters] = useState({
    startDate: defaultStartDate,
    endDate: today,
    shift: 'all'
  });
  const [appliedFilters, setAppliedFilters] = useState({
    startDate: defaultStartDate,
    endDate: today,
    shift: 'all'
  });
  const [machineData, setMachineData] = useState([]);
  const [hasFetched, setHasFetched] = useState(false);
  const [loading, setLoading] = useState(false);

  const initialLooms = data?.looms || [];

  useEffect(() => {
    const fetchMachineReport = async () => {
      setLoading(true);
      try {
        const response = await axios.get(
          `${API_URL}/api/reports/machine?start_date=${appliedFilters.startDate}&end_date=${appliedFilters.endDate}&shift=${appliedFilters.shift}`,
          { withCredentials: true }
        );
        setMachineData(response.data.machine_report || []);
        setHasFetched(true);
      } catch (err) {
        console.error('Failed to fetch machine performance report:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMachineReport();
  }, [appliedFilters.startDate, appliedFilters.endDate, appliedFilters.shift]);

  const handleApply = () => {
    if (filters.startDate > filters.endDate) return;
    setAppliedFilters({ ...filters });
  };

  const looms = hasFetched ? machineData : initialLooms;

  const getStatsForLoom = (loom) => {
    const speed = loom.speed || loom.rpm || 0;
    const efficiency = loom.efficiency !== undefined ? parseFloat(loom.efficiency) : 0;
    const totalPicks = loom.total_picks || loom.picks || loom.current_picks || 0;
    const fabricLength = loom.total_meters !== undefined && loom.total_meters !== null ? parseFloat(loom.total_meters) : (loom.meters !== undefined ? parseFloat(loom.meters) : parseFloat(loom._length || 0));
    const warpStops = loom.warp_stops || loom.warp || 0;
    const fillingStops = loom.filling_stops || loom.filling || 0;
    const otherStops = loom.other_stops || loom.other || 0;
    const totalStops = loom.stops !== undefined ? loom.stops : (warpStops + fillingStops + otherStops);
    
    const runSecs = loom.runningtime || (loom.run_hours ? loom.run_hours * 3600 : 0);
    const runHours = Math.floor(runSecs / 3600);
    const runMins = Math.floor((runSecs % 3600) / 60);
    
    const pickRate = speed > 0 ? Math.round(speed * (efficiency / 100)) : 0;
    const article = loom.article || loom.article_id?.article_code || 'General';
    const shift = loom.shift || 'A';
    const date = loom.date || appliedFilters.startDate;

    return {
      pickRate,
      efficiency,
      runTime: { hours: runHours, minutes: runMins },
      date,
      shift,
      totalPicks,
      fabricLength: Math.round(fabricLength * 10) / 10,
      totalStops,
      warpStops,
      fillingStops,
      otherStops,
      starts: Math.max(0, totalStops),
      rpm: speed,
      article
    };
  };

  // Filter looms by shift
  const filteredLooms = appliedFilters.shift === 'all'
    ? looms 
    : looms.filter(loom => getStatsForLoom(loom).shift === appliedFilters.shift);

  // Calculate summary stats
  const summaryStats = {
    totalMachines: filteredLooms.length,
    totalPicks: filteredLooms.reduce((sum, l) => sum + getStatsForLoom(l).totalPicks, 0),
    totalFabric: filteredLooms.reduce((sum, l) => sum + getStatsForLoom(l).fabricLength, 0).toFixed(1),
    avgEfficiency: filteredLooms.length > 0
      ? (filteredLooms.reduce((sum, l) => sum + getStatsForLoom(l).efficiency, 0) / filteredLooms.length).toFixed(1)
      : '0.0',
    totalStops: filteredLooms.reduce((sum, l) => sum + getStatsForLoom(l).totalStops, 0),
    running: filteredLooms.filter(l => l.status === 'running' || getStatsForLoom(l).rpm > 0).length,
    stopped: filteredLooms.filter(l => l.status !== 'running' && getStatsForLoom(l).rpm === 0).length
  };

  const exportCSV = () => {
    if (filteredLooms.length === 0) {
      alert('No data to export');
      return;
    }

    const headers = [
      'Machine', 'Article', 'Pick (PPM)', 'Efficiency %', 'Run Time', 'Date', 'Shift',
      'Total Picks', 'Fabric Length (m)', 'Total Stops', 'Warp Stops', 'Filling Stops',
      'Other Stops', 'Starts', 'Speed (RPM)'
    ];

    const rows = filteredLooms.map(l => {
      const stats = getStatsForLoom(l);
      return [
        l.loom_number,
        stats.article,
        stats.pickRate,
        stats.efficiency.toFixed(1),
        `${stats.runTime.hours}h ${stats.runTime.minutes}m`,
        stats.date,
        stats.shift,
        stats.totalPicks,
        stats.fabricLength,
        stats.totalStops,
        stats.warpStops,
        stats.fillingStops,
        stats.otherStops,
        stats.starts,
        Math.round(stats.rpm)
      ];
    });

    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `machine-performance-${appliedFilters.startDate}-to-${appliedFilters.endDate}-shift-${appliedFilters.shift}.csv`;
    a.click();
  };

  const exportPDF = () => {
    exportCSV();
  };

  if (parentLoading || loading) return <LoadingScreen label="Loading machine report..." />;

  return (
    <div className="analytics-page space-y-4">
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
              className="w-full px-3 py-2 text-white bg-blue-600 rounded-md text-sm font-semibold hover:bg-blue-700 shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Loading...' : 'Apply Filter'}
            </button>
          </div>
          <div className="flex items-end gap-2">
            <button
              onClick={exportCSV}
              className="flex-1 px-3 py-2 bg-emerald-600 text-white rounded-md text-sm font-semibold hover:bg-emerald-700 shadow-sm"
            >
              Export CSV
            </button>
            <button
              onClick={exportPDF}
              className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-md text-sm font-semibold hover:bg-blue-700 shadow-sm"
            >
              Export Data
            </button>
          </div>
        </div>
      </div>

      {/* Summary Stats Header */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg border border-blue-200 p-3 shadow-xs">
          <p className="text-gray-600 font-medium">Total Machines</p>
          <p className="text-2xl font-bold font-mono" style={{ color: 'rgb(29, 78, 216)' }}>{summaryStats.totalMachines}</p>
        </div>
        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg border border-green-200 p-3 shadow-xs">
          <p className="text-gray-600 font-medium">Total Picks</p>
          <p className="text-2xl font-bold font-mono text-green-700">{summaryStats.totalPicks.toLocaleString()}</p>
        </div>
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg border border-purple-200 p-3 shadow-xs">
          <p className="text-gray-600 font-medium">Avg Efficiency</p>
          <p className="text-2xl font-bold font-mono text-purple-700">{summaryStats.avgEfficiency}%</p>
        </div>
        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg border border-orange-200 p-3 shadow-xs">
          <p className="text-gray-600 font-medium">Total Fabric Length</p>
          <p className="text-2xl font-bold font-mono text-orange-700">{summaryStats.totalFabric} m</p>
        </div>
      </div>

      {/* Production Control Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 bg-slate-900 text-white">
              <tr>
                <th className="px-3 py-2.5 text-xs font-bold whitespace-nowrap">Machine</th>
                <th className="px-3 py-2.5 text-xs font-bold whitespace-nowrap">Article</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Pick (PPM)</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Efficiency %</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Run Time</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Date</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Shift</th>
                <th className="px-3 py-2.5 text-right text-xs font-bold whitespace-nowrap">Total Picks</th>
                <th className="px-3 py-2.5 text-right text-xs font-bold whitespace-nowrap">Fabric (m)</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Total Stops</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Warp</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Filling</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Other</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Starts</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold whitespace-nowrap">Speed (RPM)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredLooms.length > 0 ? (
                filteredLooms.map(loom => {
                  const stats = getStatsForLoom(loom);
                  const effColor = stats.efficiency > 85 ? 'bg-emerald-100/70 text-emerald-900 font-bold' : stats.efficiency >= 70 ? 'bg-amber-100/70 text-amber-900 font-bold' : 'bg-rose-100/70 text-rose-900 font-bold';
                  const stopsColor = stats.totalStops <= 10 ? 'text-emerald-700' : stats.totalStops <= 30 ? 'text-amber-700' : 'text-rose-700 font-bold';

                  return (
                    <tr key={loom._id || loom.loom_number} className="hover:bg-blue-50/50 transition-colors">
                      <td className="px-3 py-2.5 font-mono font-bold text-sm text-blue-700">{loom.loom_number}</td>
                      <td className="px-3 py-2.5 text-sm font-sans font-medium text-gray-800">{stats.article}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-sm font-bold">{stats.pickRate}</td>
                      <td className={`px-3 py-2.5 text-center font-mono text-sm ${effColor}`}>
                        {stats.efficiency.toFixed(1)}%
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-sm">{stats.runTime.hours}h {String(stats.runTime.minutes).padStart(2, '0')}m</td>
                      <td className="px-3 py-2.5 text-center text-sm font-mono">{stats.date}</td>
                      <td className="px-3 py-2.5 text-center font-bold text-sm text-blue-800">{stats.shift}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-sm font-bold">{stats.totalPicks ? stats.totalPicks.toLocaleString() : 0}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-sm font-bold text-emerald-700">{stats.fabricLength} m</td>
                      <td className={`px-3 py-2.5 text-center font-mono font-bold text-sm ${stopsColor}`}>
                        {stats.totalStops}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-sm">{stats.warpStops}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-sm">{stats.fillingStops}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-sm">{stats.otherStops}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-sm">{stats.starts}</td>
                      <td className="px-3 py-2.5 text-center font-mono text-sm font-bold">{Math.round(stats.rpm)}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="15" className="px-4 py-8 text-center text-gray-500 font-medium">
                    No machine data available for selected filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Info */}
      <div className="text-xs text-gray-600 text-center font-mono">
        Generated for {appliedFilters.startDate} to {appliedFilters.endDate} • Shift: {appliedFilters.shift === 'all' ? 'All' : `${appliedFilters.shift}`} • Running: {summaryStats.running} • Stopped: {summaryStats.stopped}
      </div>
    </div>
  );
}

export default MachinePerformanceReport;
