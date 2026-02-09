import React, { useState } from 'react';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts/core';
import { BarChart, HeatmapChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, HeatmapChart, GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, CanvasRenderer]);

function GroupPerformanceScreen() {
  const [filters, setFilters] = useState({
    date: new Date().toISOString().split('T')[0],
    shift: 'all',
    group: 'all'
  });

  // Mock data
  const groups = [
    { name: 'Group A', avgEfficiency: 88, totalStops: 12, fabricLength: 2500 },
    { name: 'Group B', avgEfficiency: 92, totalStops: 8, fabricLength: 2800 },
    { name: 'Group C', avgEfficiency: 85, totalStops: 15, fabricLength: 2300 }
  ];

  const machines = [
    { group: 'Group A', machine: 'L-001', weaver: 'John Doe', efficiency: 90, stops: 4, fabric: 850 },
    { group: 'Group A', machine: 'L-002', weaver: 'Jane Smith', efficiency: 86, stops: 5, fabric: 820 },
    { group: 'Group B', machine: 'L-006', weaver: 'Bob Wilson', efficiency: 94, stops: 2, fabric: 950 },
    { group: 'Group B', machine: 'L-007', weaver: 'Alice Brown', efficiency: 90, stops: 3, fabric: 900 },
    { group: 'Group C', machine: 'L-011', weaver: 'Charlie Davis', efficiency: 82, stops: 7, fabric: 780 }
  ];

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
    <div className="space-y-6">
      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
              {groups.map(g => <option key={g.name} value={g.name}>{g.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {groups.map(group => (
          <div key={group.name} className="bg-white rounded-lg border border-slate-200 p-4">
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
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Group</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Machine</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Weaver</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Efficiency</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Stops</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase cursor-move">Fabric Length</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {machines.map((m, idx) => (
                <tr key={idx} className="hover:bg-blue-50">
                  <td className="px-4 py-3 font-medium">{m.group}</td>
                  <td className="px-4 py-3 font-mono font-bold">{m.machine}</td>
                  <td className="px-4 py-3 text-sm">{m.weaver}</td>
                  <td className="px-4 py-3 font-mono font-bold">{m.efficiency}%</td>
                  <td className="px-4 py-3 font-mono text-red-600">{m.stops}</td>
                  <td className="px-4 py-3 font-mono">{m.fabric}m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Group Comparison</h3>
          <ReactEChartsCore echarts={echarts} option={comparisonChart} style={{ height: 300 }} />
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Efficiency Heatmap</h3>
          <ReactEChartsCore echarts={echarts} option={heatmapChart} style={{ height: 300 }} />
        </div>
      </div>
    </div>
  );
}

export default GroupPerformanceScreen;