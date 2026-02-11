import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function MachinePerformanceReport({ data, loading }) {
  const [filters, setFilters] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'all'
  });
  const [loomStats, setLoomStats] = useState({});
  const [statsLoading, setStatsLoading] = useState(false);

  const looms = data.looms || [];

  // Fetch detailed stats for looms
  useEffect(() => {
    const fetchLoomStats = async () => {
      if (looms.length === 0) return;
      setStatsLoading(true);
      const stats = {};

      for (const loom of looms) {
        try {
          const response = await axios.get(`${API_URL}/api/looms/${loom._id}/timeline`, { withCredentials: true });
          const timeline = response.data.timeline || [];
          stats[loom._id] = calculateLoomStats(timeline, loom);
        } catch (error) {
          console.error(`Failed to fetch stats for ${loom.loom_number}:`, error);
          stats[loom._id] = getDefaultStats();
        }
      }
      setLoomStats(stats);
      setStatsLoading(false);
    };

    fetchLoomStats();
  }, [looms]);

  // Calculate comprehensive statistics from timeline
  const calculateLoomStats = (timeline, loom) => {
    const last24h = timeline.slice(-288) || [];

    if (last24h.length === 0) {
      return getDefaultStats();
    }

    // Calculate run time
    const runningLogs = last24h.filter(t => t.status === 'running');
    const runTimeMinutes = runningLogs.length * 5;
    const runTimeHours = Math.floor(runTimeMinutes / 60);
    const runTimeMin = runTimeMinutes % 60;

    // Calculate pick rate (picks per minute)
    const totalPicksInTimeline = last24h.reduce((sum, t) => sum + (t.picks || 0), 0);
    const pickRate = runningLogs.length > 0 ? (totalPicksInTimeline / (runningLogs.length * 5)).toFixed(1) : 0;

    // Calculate stops
    let totalStops = 0;
    let warpStops = 0;
    let fillingStops = 0;
    let otherStops = 0;
    let currentStop = null;

    last24h.forEach((log) => {
      if (log.status === 'stopped' || log.stop_reason) {
        if (!currentStop) {
          currentStop = { reason: log.stop_reason };
        }
      } else if (currentStop) {
        totalStops++;
        if (currentStop.reason === 'warp_break') warpStops++;
        else if (currentStop.reason === 'filling_break') fillingStops++;
        else otherStops++;
        currentStop = null;
      }
    });

    // Fabric length
    const fabricLength = (totalPicksInTimeline / 170).toFixed(1);

    // Get shift
    const recentLog = last24h[last24h.length - 1];
    const shift = recentLog?.shift || 'A';

    // Calculate starts
    let starts = 0;
    for (let i = 1; i < last24h.length; i++) {
      const prevStatus = last24h[i - 1].status;
      const currStatus = last24h[i].status;
      if ((prevStatus === 'stopped' || prevStatus === 'waiting') && currStatus === 'running') {
        starts++;
      }
    }

    return {
      pickRate: parseFloat(pickRate),
      efficiency: loom.efficiency || 0,
      runTime: { hours: runTimeHours, minutes: runTimeMin },
      date: new Date().toISOString().split('T')[0],
      shift,
      totalPicks: loom.current_picks || 0,
      fabricLength: parseFloat(fabricLength),
      totalStops,
      warpStops,
      fillingStops,
      otherStops,
      starts,
      rpm: loom.rpm || 0
    };
  };

  const getDefaultStats = () => ({
    pickRate: 0,
    efficiency: 0,
    runTime: { hours: 0, minutes: 0 },
    date: new Date().toISOString().split('T')[0],
    shift: 'A',
    totalPicks: 0,
    fabricLength: 0,
    totalStops: 0,
    warpStops: 0,
    fillingStops: 0,
    otherStops: 0,
    starts: 0,
    rpm: 0
  });

  // Filter looms by shift
  const filteredLooms = filters.shift === 'all' 
    ? looms 
    : looms.filter(loom => {
        const stats = loomStats[loom._id] || getDefaultStats();
        return stats.shift === filters.shift;
      });

  // Calculate summary stats
  const summaryStats = {
    totalMachines: filteredLooms.length,
    totalPicks: filteredLooms.reduce((sum, l) => sum + (loomStats[l._id]?.totalPicks || 0), 0),
    totalFabric: filteredLooms.reduce((sum, l) => sum + (loomStats[l._id]?.fabricLength || 0), 0).toFixed(1),
    avgEfficiency: filteredLooms.length > 0
      ? (filteredLooms.reduce((sum, l) => sum + (loomStats[l._id]?.efficiency || 0), 0) / filteredLooms.length).toFixed(1)
      : 0,
    totalStops: filteredLooms.reduce((sum, l) => sum + (loomStats[l._id]?.totalStops || 0), 0),
    running: filteredLooms.filter(l => l.status === 'running').length,
    stopped: filteredLooms.filter(l => l.status === 'stopped').length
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
      const stats = loomStats[l._id] || getDefaultStats();
      return [
        l.loom_number,
        l.article_id?.article_code || 'N/A',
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
    a.download = `machine-performance-${filters.date}-shift-${filters.shift}.csv`;
    a.click();
  };

  const exportPDF = () => {
    alert('PDF export - Integration with jsPDF library needed');
  };

  if (loading || statsLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <h3 className="text-sm font-bold text-gray-700 mb-3">FILTERS</h3>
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
          <div />
          <div className="flex items-end gap-2">
            <button
              onClick={exportCSV}
              className="flex-1 px-3 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700"
            >
              Export CSV
            </button>
            <button
              onClick={exportPDF}
              className="flex-1 px-3 py-2 bg-red-600 text-white rounded-md text-sm font-medium hover:bg-red-700"
            >
              Export PDF
            </button>
          </div>
        </div>
      </div>

      {/* Summary Stats Header */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg border border-blue-200 p-3">
          <p className="text-gray-600 font-medium">Total Machines</p>
          <p className="text-2xl font-bold" style={{ color: 'rgb(29, 78, 216)' }}>{summaryStats.totalMachines}</p>
        </div>
        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg border border-green-200 p-3">
          <p className="text-gray-600 font-medium">Total Picks</p>
          <p className="text-2xl font-bold text-green-700">{summaryStats.totalPicks.toLocaleString()}</p>
        </div>
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg border border-purple-200 p-3">
          <p className="text-gray-600 font-medium">Avg Efficiency</p>
          <p className="text-2xl font-bold text-purple-700">{summaryStats.avgEfficiency}%</p>
        </div>
        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg border border-orange-200 p-3">
          <p className="text-gray-600 font-medium">Total Stops</p>
          <p className="text-2xl font-bold text-orange-700">{summaryStats.totalStops}</p>
        </div>
      </div>

      {/* Production Control Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead className="sticky top-0 bg-slate-900 text-white">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-bold whitespace-nowrap">Machine</th>
                <th className="px-3 py-2 text-left text-xs font-bold whitespace-nowrap">Article</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Pick (PPM)</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Efficiency %</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Run Time</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Date</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Shift</th>
                <th className="px-3 py-2 text-right text-xs font-bold whitespace-nowrap">Total Picks</th>
                <th className="px-3 py-2 text-right text-xs font-bold whitespace-nowrap">Fabric (m)</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Total Stops</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Warp</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Filling</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Other</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Starts</th>
                <th className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">Speed (RPM)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredLooms.length > 0 ? (
                filteredLooms.map(loom => {
                  const stats = loomStats[loom._id] || getDefaultStats();
                  const effColor = stats.efficiency > 95 ? 'bg-green-100' : stats.efficiency >= 90 ? 'bg-yellow-100' : stats.efficiency >= 85 ? 'bg-orange-100' : 'bg-red-100';
                  const stopsColor = stats.totalStops <= 2 ? 'bg-green-100' : stats.totalStops <= 5 ? 'bg-orange-100' : 'bg-red-100';

                  return (
                    <tr key={loom._id} className="hover:bg-blue-50 transition-colors">
                      <td className="px-3 py-2 font-mono font-bold text-sm">{loom.loom_number}</td>
                      <td className="px-3 py-2 text-sm">{loom.article_id?.article_code || 'N/A'}</td>
                      <td className="px-3 py-2 text-center font-mono text-sm font-bold">{stats.pickRate}</td>
                      <td className={`px-3 py-2 text-center font-mono font-bold text-sm ${effColor}`}>
                        {stats.efficiency.toFixed(1)}%
                      </td>
                      <td className="px-3 py-2 text-center font-mono text-sm">{stats.runTime.hours}h {String(stats.runTime.minutes).padStart(2, '0')}m</td>
                      <td className="px-3 py-2 text-center text-sm">{stats.date}</td>
                      <td className="px-3 py-2 text-center font-bold text-sm">{stats.shift}</td>
                      <td className="px-3 py-2 text-right font-mono text-sm">{stats.totalPicks.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right font-mono text-sm">{stats.fabricLength} m</td>
                      <td className={`px-3 py-2 text-center font-mono font-bold text-sm ${stopsColor}`}>
                        {stats.totalStops}
                      </td>
                      <td className="px-3 py-2 text-center font-mono text-sm">{stats.warpStops}</td>
                      <td className="px-3 py-2 text-center font-mono text-sm">{stats.fillingStops}</td>
                      <td className="px-3 py-2 text-center font-mono text-sm">{stats.otherStops}</td>
                      <td className="px-3 py-2 text-center font-mono text-sm">{stats.starts}</td>
                      <td className="px-3 py-2 text-center font-mono text-sm">{Math.round(stats.rpm)}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="15" className="px-4 py-8 text-center text-gray-500">
                    No machine data available for selected filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Info */}
      <div className="text-xs text-gray-600 text-center">
        Generated for {filters.date} • Shift: {filters.shift === 'all' ? 'All' : `${filters.shift}`} • Running: {summaryStats.running} • Stopped: {summaryStats.stopped}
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

export default MachinePerformanceReport;
