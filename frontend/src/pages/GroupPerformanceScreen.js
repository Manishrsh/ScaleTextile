import React, { useMemo, useState, useEffect } from 'react';
import axios from 'axios';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

const API_URL = process.env.REACT_APP_BACKEND_URL || '';
const METRICS = {
  efficiency: { label: 'Efficiency', unit: '%', value: (group) => Number(group.avgEfficiency) || 0, color: '#178c79', format: (value) => `${value}%` },
  stops: { label: 'Stops', unit: 'events', value: (group) => Number(group.totalStops) || 0, color: '#d97757', format: (value) => `${value}` },
  output: { label: 'Fabric output', unit: 'm', value: (group) => Number(group.fabricLength) || 0, color: '#3976a8', format: (value) => `${Number(value).toLocaleString()} m` }
};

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
  const [activeMetric, setActiveMetric] = useState('efficiency');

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

  const visibleGroups = useMemo(() => (
    appliedFilters.group === 'all'
      ? groups
      : groups.filter((group) => String(group.id) === String(appliedFilters.group))
  ), [groups, appliedFilters.group]);

  const visibleMachines = useMemo(() => (
    appliedFilters.group === 'all'
      ? machines
      : machines.filter((machine) => String(machine.groupId) === String(appliedFilters.group))
  ), [machines, appliedFilters.group]);

  const chartOption = useMemo(() => {
    const metric = METRICS[activeMetric];
    const sortedGroups = [...visibleGroups].sort((a, b) => metric.value(a) - metric.value(b));
    return {
      animationDuration: 450,
      grid: { left: 10, right: 40, top: 12, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#102a43',
        borderWidth: 0,
        textStyle: { color: '#fff' },
        formatter: (items) => {
          const item = items[0];
          return `<strong>${item.name}</strong><br/>${metric.label}: ${metric.format(item.value)}`;
        }
      },
      xAxis: {
        type: 'value',
        name: metric.unit,
        nameTextStyle: { color: '#738797', fontSize: 11, padding: [0, 0, 0, 8] },
        axisLabel: { color: '#738797', fontSize: 11 },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: '#e8eef2', type: 'dashed' } },
        ...(activeMetric === 'efficiency' ? { min: 0, max: 100 } : {})
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: sortedGroups.map((group) => group.name),
        axisLabel: { color: '#304b5d', fontSize: 12, fontWeight: 600 },
        axisLine: { show: false },
        axisTick: { show: false }
      },
      series: [{
        type: 'bar',
        barWidth: 18,
        showBackground: true,
        backgroundStyle: { color: '#f0f4f6', borderRadius: 9 },
        itemStyle: { color: metric.color, borderRadius: [0, 9, 9, 0] },
        label: {
          show: true,
          position: 'right',
          color: '#304b5d',
          fontSize: 11,
          fontWeight: 700,
          formatter: ({ value }) => metric.format(value)
        },
        data: sortedGroups.map((group) => metric.value(group))
      }]
    };
  }, [activeMetric, visibleGroups]);

  const summary = useMemo(() => {
    if (!visibleGroups.length) return { avgEfficiency: 0, totalStops: 0, fabricLength: 0, machineCount: 0 };
    return {
      avgEfficiency: visibleGroups.reduce((sum, group) => sum + (Number(group.avgEfficiency) || 0) * (Number(group.machineCount) || 0), 0)
        / (visibleGroups.reduce((sum, group) => sum + (Number(group.machineCount) || 0), 0) || 1),
      totalStops: visibleGroups.reduce((sum, group) => sum + (Number(group.totalStops) || 0), 0),
      fabricLength: visibleGroups.reduce((sum, group) => sum + (Number(group.fabricLength) || 0), 0),
      machineCount: visibleMachines.length
    };
  }, [visibleGroups, visibleMachines]);

  const handleApply = () => setAppliedFilters({ ...filters });

  return (
    <section className="analytics-page group-performance-page flex flex-col gap-5">
      <header className="analytics-page-intro">
        <div>
          <p className="dashboard-eyebrow">Analytics / Groups</p>
          <h3 className="text-xl font-bold text-slate-900">Group performance</h3>
          <p className="mt-1 text-sm text-slate-500">Compare efficiency, downtime, and output by machine group.</p>
        </div>
        <span className="group-performance-updated">{groups.length} {groups.length === 1 ? 'group' : 'groups'} in view</span>
      </header>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</div>}

      <form className="analytics-panel group-performance-filters" onSubmit={(event) => { event.preventDefault(); handleApply(); }}>
        <div className="group-performance-filter-grid">
          <div className="group-performance-field">
            <label htmlFor="group-performance-date">Production date</label>
            <input id="group-performance-date" type="date" value={filters.date} onChange={(event) => setFilters({ ...filters, date: event.target.value })} />
          </div>
          <div className="group-performance-field">
            <label htmlFor="group-performance-shift">Shift</label>
            <select id="group-performance-shift" value={filters.shift} onChange={(event) => setFilters({ ...filters, shift: event.target.value })}>
              <option value="all">All shifts</option>
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
            </select>
          </div>
          <div className="group-performance-field">
            <label htmlFor="group-performance-group">Machine group</label>
            <select id="group-performance-group" value={filters.group} onChange={(event) => setFilters({ ...filters, group: event.target.value })}>
              <option value="all">All groups</option>
              {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
          </div>
          <button type="submit" disabled={loading} className="group-performance-apply" data-testid="group-performance-apply-filters">
            {loading && <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />}
            {loading ? 'Updating…' : 'Update analytics'}
          </button>
        </div>
        <p className="group-performance-filter-note">Choose a date, shift, and group to refine the production view.</p>
      </form>

      <div className="group-performance-summary" aria-label="Production overview">
        <article className="analytics-panel group-performance-stat">
          <span className="group-performance-stat-label">Average efficiency</span>
          <strong>{loading ? '—' : `${summary.avgEfficiency.toFixed(1)}%`}</strong>
          <span className="group-performance-stat-detail">Across {groups.length} {groups.length === 1 ? 'group' : 'groups'}</span>
        </article>
        <article className="analytics-panel group-performance-stat">
          <span className="group-performance-stat-label">Total stops</span>
          <strong>{loading ? '—' : summary.totalStops.toLocaleString()}</strong>
          <span className="group-performance-stat-detail">Recorded stoppage events</span>
        </article>
        <article className="analytics-panel group-performance-stat">
          <span className="group-performance-stat-label">Fabric output</span>
          <strong>{loading ? '—' : `${summary.fabricLength.toLocaleString()} m`}</strong>
          <span className="group-performance-stat-detail">From {summary.machineCount} machines</span>
        </article>
      </div>

      <section className="analytics-panel group-performance-chart" aria-labelledby="group-chart-title">
        <div className="group-performance-chart-header">
          <div>
            <p className="group-performance-section-kicker">Group comparison</p>
            <h4 id="group-chart-title">Performance by metric</h4>
            <p>Switch metrics to compare groups on a consistent scale.</p>
          </div>
          <div className="group-performance-metric-switch" role="group" aria-label="Chart metric">
            {Object.entries(METRICS).map(([key, metric]) => (
              <button key={key} type="button" aria-pressed={activeMetric === key} onClick={() => setActiveMetric(key)}>
                {metric.label}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className="group-performance-chart-state" role="status">Loading group comparison…</div>
        ) : visibleGroups.length ? (
          <div role="img" aria-label={`${METRICS[activeMetric].label} comparison across ${visibleGroups.length} groups`}>
            <ReactEChartsCore echarts={echarts} option={chartOption} notMerge style={{ height: Math.max(240, visibleGroups.length * 54 + 32), width: '100%' }} />
          </div>
        ) : (
          <div className="group-performance-chart-state">{error ? 'Group metrics could not be loaded.' : 'No group data is available for the selected filters.'}</div>
        )}
      </section>

      <section className="analytics-panel group-performance-table" aria-labelledby="group-machine-title">
        <div className="group-performance-table-header">
          <div>
            <p className="group-performance-section-kicker">Machine detail</p>
            <h4 id="group-machine-title">Production by machine</h4>
          </div>
          <span>{visibleMachines.length} {visibleMachines.length === 1 ? 'machine' : 'machines'}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th scope="col">Group</th>
                <th scope="col">Machine</th>
                <th scope="col">Weaver</th>
                <th scope="col">Efficiency</th>
                <th scope="col">Stops</th>
                <th scope="col">Fabric length</th>
              </tr>
            </thead>
            <tbody>
              {visibleMachines.length ? visibleMachines.map((machine, index) => (
                <tr key={`${machine.groupId}-${machine.machine}-${index}`}>
                  <td>{machine.group}</td>
                  <td className="group-performance-machine-id">{machine.machine}</td>
                  <td>{machine.weaver || '—'}</td>
                  <td><span className="group-performance-efficiency">{Number(machine.efficiency || 0).toFixed(1)}%</span></td>
                  <td>{machine.stops ?? 0}</td>
                  <td>{Number(machine.fabric || 0).toLocaleString()} m</td>
                </tr>
              )) : (
                <tr><td colSpan="6" className="group-performance-no-data">No machine data for the selected filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}

export default GroupPerformanceScreen;
