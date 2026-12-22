import React, { useState, useEffect } from 'react';
import axios from 'axios';
import LoadingScreen from '../../components/LoadingScreen';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function ProductionMonitoringReport({ data, loading: parentLoading }) {
  const today = new Date().toISOString().split('T')[0];
  const defaultStartDate = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const [filters, setFilters] = useState({
    startDate: defaultStartDate,
    endDate: today,
    shift: 'all',
    status: 'all'
  });
  const [appliedFilters, setAppliedFilters] = useState({
    startDate: defaultStartDate,
    endDate: today,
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
  const [fetchedLooms, setFetchedLooms] = useState([]);
  const [hasFetched, setHasFetched] = useState(false);
  const [loading, setLoading] = useState(false);

  const initialLooms = data?.looms || [];

  useEffect(() => {
    const fetchLoomsForDate = async () => {
      setLoading(true);
      try {
        const response = await axios.get(
          `${API_URL}/api/reports/machine?start_date=${appliedFilters.startDate}&end_date=${appliedFilters.endDate}&shift=${appliedFilters.shift}`,
          { withCredentials: true }
        );
        setFetchedLooms((response.data.machine_report || []).map((loom, index) => ({
          ...loom,
          id: `${loom.loom_number || loom.machine}-${loom.date || index}-${loom.shift || ''}`,
          assigned_weaver: loom.assigned_weaver || loom.weaver || 'Unassigned',
        })));
        setHasFetched(true);
      } catch (err) {
        console.error('Failed to fetch looms for production report:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchLoomsForDate();
  }, [appliedFilters.startDate, appliedFilters.endDate, appliedFilters.shift]);

  const looms = hasFetched ? fetchedLooms : initialLooms;

  useEffect(() => {
    // Process loom data for display
    const processed = looms.map((loom, idx) => {
      const picks = loom.picks || loom.current_picks || 0;
      const meters = loom.meters !== undefined && loom.meters !== null ? parseFloat(loom.meters) : parseFloat(loom._length || 0);
      const article = loom.article || loom.article_id?.article_code || 'General';
      const rpm = Math.round(loom.speed || loom.rpm || 0);
      const eff = parseFloat(loom.efficiency || 0);

      return {
        id: loom._id || loom.id || `m-${loom.machine || idx}`,
        machine: loom.loom_number || `L-${loom.machine}`,
        date: loom.date || appliedFilters.startDate,
        shift: loom.shift || 'A',
        article,
        status: loom.status || (rpm > 0 ? 'running' : 'stopped'),
        efficiency: eff.toFixed(1),
        picks,
        fabricLength: meters > 0 ? meters.toFixed(1) : (picks / 170).toFixed(1),
        weaver: loom.assigned_weaver || loom.assigned_weaver_id?.name || 'Unassigned',
        rpm
      };
    });

    // Apply filters
    const filtered = processed.filter(item => {
      if (appliedFilters.status !== 'all' && item.status !== appliedFilters.status) return false;
      return true;
    });

    setReportData(filtered);

    // Calculate statistics
    const totalPicks = filtered.reduce((sum, l) => sum + l.picks, 0);
    const totalFabricSum = filtered.reduce((sum, l) => sum + parseFloat(l.fabricLength || 0), 0);
    const avgEfficiency = filtered.length > 0 
      ? (filtered.reduce((sum, l) => sum + parseFloat(l.efficiency), 0) / filtered.length).toFixed(1)
      : '0.0';
    const machinesRunning = filtered.filter(l => l.status === 'running' || l.rpm > 0).length;

    setStats({
      totalPicks,
      totalFabric: totalFabricSum.toFixed(1),
      avgEfficiency,
      totalRuns: new Set(filtered.map((loom) => loom.machine)).size,
      totalStops: filtered.filter(l => l.status === 'stopped' && l.rpm === 0).length,
      machinesRunning
    });
  }, [looms, appliedFilters]);

  const handleApply = () => {
    if (filters.startDate > filters.endDate) return;
    setAppliedFilters({ ...filters });
  };

  const exportCSV = () => {
    if (reportData.length === 0) {
      alert('No data to export');
      return;
    }

    const headers = ['Machine', 'Date', 'Shift', 'Article', 'Status', 'Efficiency %', 'Total Picks', 'Fabric Length (m)', 'Weaver', 'RPM'];
    const rows = reportData.map(item => [
      item.machine,
      item.date,
      item.shift,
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
    a.download = `production-monitoring-report-${appliedFilters.startDate}-to-${appliedFilters.endDate}.csv`;
    a.click();
  };

  if (parentLoading || loading) return <LoadingScreen label="Loading production report..." />;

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
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Status</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters({...filters, status: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm font-medium"
            >
              <option value="all">All Status</option>
              <option value="running">Running</option>
              <option value="stopped">Stopped</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={handleApply}
              disabled={loading || !filters.startDate || !filters.endDate || filters.startDate > filters.endDate}
              className="flex-1 px-3 py-2 text-white bg-blue-600 rounded-md text-sm font-semibold hover:bg-blue-700 shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Loading...' : 'Apply Filter'}
            </button>
            <button
              onClick={exportCSV}
              className="flex-1 px-3 py-2 bg-emerald-600 text-white rounded-md text-sm font-semibold hover:bg-emerald-700 shadow-sm"
            >
              Export CSV
            </button>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <StatBox label="Total Picks" value={stats.totalPicks.toLocaleString()} />
        <StatBox label="Fabric (m)" value={`${stats.totalFabric} m`} />
        <StatBox label="Avg Efficiency" value={`${stats.avgEfficiency}%`} color="text-purple-700" />
        <StatBox label="Total Machines" value={stats.totalRuns} />
        <StatBox label="Running" value={stats.machinesRunning} color="text-emerald-600" />
        <StatBox label="Stopped" value={stats.totalStops} color="text-rose-600" />
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-900 text-white sticky top-0">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-bold">Machine</th>
                <th className="px-4 py-3 text-left text-xs font-bold">Date</th>
                <th className="px-4 py-3 text-left text-xs font-bold">Shift</th>
                <th className="px-4 py-3 text-left text-xs font-bold">Article</th>
                <th className="px-4 py-3 text-center text-xs font-bold">Status</th>
                <th className="px-4 py-3 text-center text-xs font-bold">Efficiency %</th>
                <th className="px-4 py-3 text-right text-xs font-bold">Total Picks</th>
                <th className="px-4 py-3 text-right text-xs font-bold">Fabric (m)</th>
                <th className="px-4 py-3 text-left text-xs font-bold">Weaver</th>
                <th className="px-4 py-3 text-center text-xs font-bold">Speed (RPM)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono text-xs">
              {reportData.length > 0 ? (
                reportData.map((item) => (
                  <tr key={item.id} className="hover:bg-blue-50/50 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-sm text-blue-700">{item.machine}</td>
                    <td className="px-4 py-3 text-sm font-mono">{item.date}</td>
                    <td className="px-4 py-3 text-sm font-bold text-blue-800">{item.shift}</td>
                    <td className="px-4 py-3 font-sans font-medium text-gray-800 text-sm">{item.article}</td>
                    <td className="px-4 py-3 text-center font-sans">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        item.status === 'running' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {item.status.toUpperCase()}
                      </span>
                    </td>
                    <td className={`px-4 py-3 text-center font-mono font-bold text-sm ${
                      parseFloat(item.efficiency) > 85 ? 'bg-emerald-100/70 text-emerald-900' :
                      parseFloat(item.efficiency) >= 70 ? 'bg-amber-100/70 text-amber-900' :
                      'bg-rose-100/70 text-rose-900'
                    }`}>
                      {item.efficiency}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm font-bold">{item.picks.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-mono text-sm font-bold text-emerald-700">{item.fabricLength} m</td>
                    <td className="px-4 py-3 text-sm font-sans">{item.weaver}</td>
                    <td className="px-4 py-3 text-center font-mono text-sm font-bold">{item.rpm}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="10" className="px-4 py-8 text-center text-gray-500 font-medium font-sans">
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
    <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-xs">
      <p className="text-xs text-gray-500 mb-1 font-medium">{label}</p>
      <p className={`text-2xl font-bold font-mono ${color}`}>{value}</p>
    </div>
  );
}

export default ProductionMonitoringReport;
