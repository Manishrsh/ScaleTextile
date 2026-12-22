import React, { useState, useEffect } from 'react';
import axios from 'axios';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts/core';
import { BarChart, HeatmapChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, HeatmapChart, GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, CanvasRenderer]);

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function GroupPerformanceScreen() {
  const [filters, setFilters] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'all',
    group: 'all'
  });
  const [appliedFilters, setAppliedFilters] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'all',
    group: 'all'
  });
  const [groups, setGroups] = useState([]);
  const [machines, setMachines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [availableGroups, setAvailableGroups] = useState([]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await axios.get(`${API_URL}/api/analytics/group-performance`, {
          params: appliedFilters,
          withCredentials: true
        });
        setGroups(response.data.groups || []);
        setMachines(response.data.machines || []);

        // Update available groups list if not set
        if (response.data.groups) {
          setAvailableGroups((currentGroups) => (
            currentGroups.length === 0 ? response.data.groups.map(g => g.name) : currentGroups
          ));
        }
      } catch (requestError) {
        console.error('Failed to fetch group performance:', requestError);
        setError(requestError.response?.data?.error || 'Unable to load group performance analytics.');
        setGroups([]);
        setMachines([]);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [appliedFilters]);

  const handleApply = () => {
    setAppliedFilters({ ...filters });
  };

  const comparisonChart = {
    tooltip: { trigger: 'axis' },
    legend: { data: ['Avg Efficiency', 'Total Stops'] },
    xAxis: { type: 'category', data: groups.map(g => g.name) },
    yAxis: { type: 'value' },
    series: [
      { name: 'Avg Efficiency', type: 'bar', data: groups.map(g => g.avgEfficiency), itemStyle: { color: '#10b981' } },
      { name: 'Total Stops', type: 'bar', data: groups.map(g => g.totalStops), itemStyle: { color: '#ef4444' } }
    ]
  };

  const heatmapData = machines.map((m, idx) => [m.group, m.machine, m.efficiency]);
  const heatmapChart = {
    tooltip: { position: 'top' },
    grid: { height: '50%', top: '10%' },
    xAxis: { type: 'category', data: [...new Set(machines.map(m => m.group))] },
    yAxis: { type: 'category', data: machines.map(m => m.machine) },
    visualMap: {
      min: 70,
      max: 100,
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: '15%',
      inRange: { color: ['#ef4444', '#f59e0b', '#10b981'] }
    },
    series: [{
      type: 'heatmap',
      data: heatmapData.map((d, idx) => [machines[idx].group, machines[idx].machine, d[2]]),
      label: { show: true },
      emphasis: { itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0, 0, 0, 0.5)' } }
    }]
  };

  return (
    <section className="analytics-page space-y-5">
      <div className="analytics-page-intro">
        <div>
          <p className="dashboard-eyebrow">Analytics / Groups</p>
          <h3 className="text-xl font-bold text-slate-900">Group performance</h3>
          <p className="mt-1 text-sm text-slate-500">Compare efficiency, downtime, and output by machine group.</p>
        </div>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</div>}
      {/* Filters */}
      <div className="analytics-panel p-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Date</label>
            <input type="date" value={filters.date} onChange={(e) => setFilters({...filters, date: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Shift</label>
            <select value={filters.shift} onChange={(e) => setFilters({...filters, shift: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm">
              <option value="all">All Shifts</option>
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Group</label>
            <select value={filters.group} onChange={(e) => setFilters({...filters, group: e.target.value})} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm">
              <option value="all">All Groups</option>
              {availableGroups.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
          <button
            type="button"
            onClick={handleApply}
            disabled={loading}
            className="w-full px-4 py-2 text-white font-medium rounded-md text-sm shadow-sm transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70 flex items-center justify-center gap-2"
            style={{ backgroundColor: 'rgb(29, 78, 216)' }}
            data-testid="group-performance-apply-filters"
          >
            {loading && <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />}
            {loading ? 'Loading...' : 'Apply Filter'}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {loading && <div className="col-span-3 text-center py-4 text-sm text-slate-500">Loading data...</div>}
        {!loading && groups.length === 0 && <div className="col-span-3 rounded-lg border border-slate-200 px-4 py-6 text-center text-sm text-slate-500">{error ? 'Group metrics could not be loaded.' : 'No group data is available for the selected filters.'}</div>}
        {groups.map(group => (
              <div key={group.name} className="analytics-panel p-4">
            <p className="text-sm font-bold mb-2" style={{ color: 'rgb(29, 78, 216)' }}>{group.name}</p>
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-gray-500">Avg Efficiency:</span>
                <span className="font-mono font-bold">{group.avgEfficiency}%</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-gray-500">Total Stops:</span>
                <span className="font-mono font-bold text-red-600">{group.totalStops}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-gray-500">Fabric Length:</span>
                <span className="font-mono font-bold">{group.fabricLength}m</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="analytics-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Group</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Machine</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Weaver</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Efficiency</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Stops</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Fabric Length</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {machines.length > 0 ? machines.map((m, idx) => (
                <tr key={idx} className="hover:bg-blue-50">
                  <td className="px-4 py-3 font-medium">{m.group}</td>
                  <td className="px-4 py-3 font-mono font-bold">{m.machine}</td>
                  <td className="px-4 py-3 text-sm">{m.weaver}</td>
                  <td className="px-4 py-3 font-mono font-bold">{m.efficiency}%</td>
                  <td className="px-4 py-3 font-mono text-red-600">{m.stops}</td>
                  <td className="px-4 py-3 font-mono">{m.fabric}m</td>
                </tr>
              )) : (
                <tr><td colSpan="6" className="text-center py-4 text-gray-500">No data available</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="analytics-panel p-5">
          <h3 className="text-lg font-bold mb-4 text-slate-900">Group comparison</h3>
          <ReactEChartsCore echarts={echarts} option={comparisonChart} style={{ height: 300 }} />
        </div>
        <div className="analytics-panel p-5">
          <h3 className="text-lg font-bold mb-4 text-slate-900">Efficiency heatmap</h3>
          <ReactEChartsCore echarts={echarts} option={heatmapChart} style={{ height: 300 }} />
        </div>
      </div>
    </section>
  );
}

export default GroupPerformanceScreen;
