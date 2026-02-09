import React, { useState, useEffect } from 'react';
import axios from 'axios';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

const API_URL = process.env.REACT_APP_BACKEND_URL;

function LongStopScreen() {
  const [filters, setFilters] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'all',
    minDuration: 30
  });
  const [stops, setStops] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, [filters]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const response = await axios.get(
        `${API_URL}/api/analytics/long-stops?days=7`,
        { withCredentials: true }
      );
      setStops(response.data.long_stops || []);
    } catch (error) {
      console.error('Failed to fetch long stops:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredStops = stops
    .filter(stop => (stop.duration_minutes || 0) >= filters.minDuration)
    .sort((a, b) => (b.duration_minutes || 0) - (a.duration_minutes || 0));

  // Group by machine for chart
  const machineStops = {};
  filteredStops.forEach(stop => {
    const machine = stop.loom_id?.loom_number || 'Unknown';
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
    const headers = ['Machine', 'Stop Start', 'Stop End', 'Duration (min)', 'Reason', 'Weaver'];
    const rows = filteredStops.map(s => [
      s.loom_id?.loom_number || 'N/A',
      new Date(s.start_time).toLocaleString(),
      s.end_time ? new Date(s.end_time).toLocaleString() : 'Ongoing',
      s.duration_minutes || 0,
      s.reason || 'Unknown',
      'N/A'
    ]);
    const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `long-stops-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  if (loading) return <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: 'rgb(29, 78, 216)' }}></div></div>;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
            <label className="block text-xs font-medium text-gray-500 mb-1">Min Duration (minutes)</label>
            <input
              type="number"
              value={filters.minDuration}
              onChange={(e) => setFilters({...filters, minDuration: parseInt(e.target.value)})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
            />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <p className="text-xs text-gray-500 mb-1">Total Long Stops</p>
          <p className="text-3xl font-bold font-mono" style={{ color: 'rgb(29, 78, 216)' }}>{filteredStops.length}</p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <p className="text-xs text-gray-500 mb-1">Total Duration</p>
          <p className="text-3xl font-bold font-mono text-red-600">{filteredStops.reduce((sum, s) => sum + (s.duration_minutes || 0), 0)}m</p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <p className="text-xs text-gray-500 mb-1">Avg Duration</p>
          <p className="text-3xl font-bold font-mono text-orange-600">
            {filteredStops.length > 0 ? Math.round(filteredStops.reduce((sum, s) => sum + (s.duration_minutes || 0), 0) / filteredStops.length) : 0}m
          </p>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <p className="text-xs text-gray-500 mb-1">Worst Machine</p>
          <p className="text-2xl font-bold font-mono text-red-600">{chartData[0]?.[0] || 'N/A'}</p>
        </div>
      </div>

      {/* Export Buttons */}
      <div className="flex justify-end gap-2">
        <button onClick={exportCSV} className="px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium">Export CSV</button>
        <button onClick={() => alert('PDF export coming soon')} className="px-4 py-2 bg-red-600 text-white rounded-md text-sm font-medium">Export PDF</button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Machine</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Stop Start</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Stop End</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Duration</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Reason</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Weaver</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredStops.map((stop, idx) => {
                const isWorst = idx < 3;
                return (
                  <tr key={idx} className={`hover:bg-blue-50 ${isWorst ? 'bg-red-50' : ''}`}>
                    <td className="px-4 py-3 font-mono font-bold">{stop.loom_id?.loom_number || 'N/A'}</td>
                    <td className="px-4 py-3 text-sm">{new Date(stop.start_time).toLocaleString()}</td>
                    <td className="px-4 py-3 text-sm">{stop.end_time ? new Date(stop.end_time).toLocaleString() : 'Ongoing'}</td>
                    <td className="px-4 py-3 font-mono font-bold text-red-600">{stop.duration_minutes || 0}m</td>
                    <td className="px-4 py-3 text-sm">{stop.reason || 'Unknown'}</td>
                    <td className="px-4 py-3 text-sm">N/A</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Top 10 Machines by Long Stop Minutes</h3>
        <ReactEChartsCore echarts={echarts} option={chartOption} style={{ height: 300 }} />
      </div>
    </div>
  );
}

export default LongStopScreen;