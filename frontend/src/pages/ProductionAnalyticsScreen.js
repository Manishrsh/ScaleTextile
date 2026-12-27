import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import LoadingScreen from '../components/LoadingScreen';
import { ChartBar, FileText, ArrowClockwise, CalendarBlank } from '@phosphor-icons/react';

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer,
]);

const API_URL = process.env.REACT_APP_BACKEND_URL || '';
const EMPTY_ARRAY = [];

const localDate = (value = new Date()) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getInitialFilters = () => {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 6);
  return {
    start_date: localDate(start),
    end_date: localDate(end),
    shift: 'all',
    group: 'all',
    article: 'all',
    machine: 'all',
  };
};

const number = (value, digits = 0) => Number(value || 0).toLocaleString(undefined, {
  maximumFractionDigits: digits,
  minimumFractionDigits: digits,
});

const percent = (value) => `${number(value, 1)}%`;

const chartGrid = { left: 54, right: 54, top: 38, bottom: 34, containLabel: true };

function MetricCard({ label, value, unit, detail, tone }) {
  return (
    <div className={`production-metric-card production-metric-${tone}`}>
      <p className="production-metric-label">{label}</p>
      <div className="production-metric-value">
        <span>{value}</span>
        {unit && <small>{unit}</small>}
      </div>
      <p className="production-metric-detail">{detail}</p>
    </div>
  );
}

function ProductionAnalyticsScreen() {
  const [filters, setFilters] = useState(getInitialFilters);
  const [appliedFilters, setAppliedFilters] = useState(getInitialFilters);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rankingMetric, setRankingMetric] = useState('total_meters');

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError('');

    axios.get(`${API_URL}/api/analytics/production`, {
      params: appliedFilters,
      withCredentials: true,
      signal: controller.signal,
    })
      .then(({ data: response }) => {
        if (!active) return;
        setData(response);
      })
      .catch((requestError) => {
        if (!active || requestError.code === 'ERR_CANCELED') return;
        console.error('Failed to fetch production analytics:', requestError);
        setError(requestError.response?.data?.error || 'Unable to load production analytics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [appliedFilters]);

  const trend = data?.trend || EMPTY_ARRAY;
  const shifts = data?.shifts || EMPTY_ARRAY;
  const machines = data?.machines || EMPTY_ARRAY;
  const articles = data?.articles || EMPTY_ARRAY;
  const stopReasons = data?.stop_reasons || EMPTY_ARRAY;
  const summary = data?.summary || {};
  const availableFilters = data?.filters || {};

  const trendOption = useMemo(() => ({
    color: ['#246b68', '#e09f3e'],
    tooltip: { trigger: 'axis' },
    legend: { top: 0, data: ['Fabric (m)', 'Efficiency'] },
    grid: chartGrid,
    xAxis: { type: 'category', data: trend.map((item) => item.label), axisLabel: { color: '#527084' } },
    yAxis: [
      { type: 'value', name: 'Meters', axisLabel: { color: '#527084' } },
      { type: 'value', name: 'Efficiency %', min: 0, max: 100, axisLabel: { color: '#527084', formatter: '{value}%' } },
    ],
    series: [
      { name: 'Fabric (m)', type: 'bar', barMaxWidth: 32, data: trend.map((item) => item.total_meters) },
      { name: 'Efficiency', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 7, data: trend.map((item) => item.avg_efficiency) },
    ],
  }), [trend]);

  const shiftOption = useMemo(() => ({
    color: ['#246b68', '#5f8fbd'],
    tooltip: { trigger: 'axis' },
    legend: { top: 0, data: ['Fabric (m)', 'Efficiency'] },
    grid: chartGrid,
    xAxis: { type: 'category', data: shifts.map((item) => item.label), axisLabel: { color: '#527084' } },
    yAxis: [
      { type: 'value', name: 'Meters', axisLabel: { color: '#527084' } },
      { type: 'value', name: 'Efficiency %', min: 0, max: 100, axisLabel: { color: '#527084', formatter: '{value}%' } },
    ],
    series: [
      { name: 'Fabric (m)', type: 'bar', barMaxWidth: 44, data: shifts.map((item) => item.total_meters) },
      { name: 'Efficiency', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 8, data: shifts.map((item) => item.avg_efficiency) },
    ],
  }), [shifts]);

  const downtimeOption = useMemo(() => ({
    color: ['#d18a32'],
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value) => `${number(value, 1)} h` },
    grid: { ...chartGrid, left: 58, right: 20, top: 24, bottom: 34 },
    xAxis: {
      type: 'category',
      data: trend.map((item) => item.label),
      axisLabel: { color: '#526775', fontFamily: 'Roboto Mono, monospace', fontSize: 10 },
      axisLine: { lineStyle: { color: '#d7e1e7' } },
    },
    yAxis: {
      type: 'value',
      name: 'Hours',
      min: 0,
      axisLabel: { color: '#526775', fontFamily: 'Roboto Mono, monospace', fontSize: 10 },
      splitLine: { lineStyle: { color: '#edf1f3' } },
    },
    series: [{
      name: 'Downtime (h)',
      type: 'bar',
      barMaxWidth: 30,
      itemStyle: { borderRadius: [3, 3, 0, 0] },
      data: trend.map((item) => item.stop_hours || 0),
    }],
  }), [trend]);

  const rankingOption = useMemo(() => {
    const ranking = [...machines]
      .sort((a, b) => Number(b[rankingMetric] || 0) - Number(a[rankingMetric] || 0))
      .slice(0, 10)
      .reverse();
    const labels = {
      total_meters: 'Fabric (m)',
      avg_efficiency: 'Efficiency (%)',
      total_stops: 'Stops',
    };
    return {
      color: rankingMetric === 'avg_efficiency' ? ['#5f8fbd'] : ['#e09f3e'],
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { ...chartGrid, left: 68 },
      xAxis: { type: 'value', axisLabel: { color: '#527084' } },
      yAxis: { type: 'category', data: ranking.map((item) => item.loom_number), axisLabel: { color: '#527084' } },
      series: [{ name: labels[rankingMetric], type: 'bar', barMaxWidth: 22, data: ranking.map((item) => item[rankingMetric] || 0) }],
    };
  }, [machines, rankingMetric]);

  const articleOption = useMemo(() => ({
    color: ['#246b68', '#5f8fbd', '#e09f3e', '#9b6aa9', '#d86c5f', '#7c9a64'],
    tooltip: { trigger: 'item', formatter: '{b}: {c} m ({d}%)' },
    legend: { bottom: 0, type: 'scroll' },
    series: [{
      name: 'Fabric by article',
      type: 'pie',
      radius: ['42%', '72%'],
      center: ['50%', '44%'],
      label: { formatter: '{b}\n{d}%' },
      data: articles.slice(0, 6).map((item) => ({ name: item.label, value: item.total_meters })),
    }],
  }), [articles]);

  const updateFilter = (name, value) => setFilters((current) => ({ ...current, [name]: value }));

  const applyFilters = () => {
    if (filters.start_date && filters.end_date && filters.start_date > filters.end_date) {
      setError('Start date must be before or equal to end date.');
      return;
    }
    setAppliedFilters({ ...filters });
  };

  const resetFilters = () => {
    const next = getInitialFilters();
    setFilters(next);
    setAppliedFilters(next);
  };

  const exportCSV = () => {
    if (!machines.length) return;
    const headers = ['Machine', 'Group', 'Article', 'Fabric (m)', 'Picks', 'Efficiency (%)', 'RPM', 'Stops', 'Running (h)', 'Availability (%)'];
    const rows = machines.map((item) => [
      item.loom_number,
      item.group,
      item.article,
      item.total_meters,
      item.total_picks,
      item.avg_efficiency,
      item.avg_rpm,
      item.total_stops,
      item.running_hours,
      item.availability,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `production-analytics-${appliedFilters.start_date}-to-${appliedFilters.end_date}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) return <LoadingScreen label="Loading production analytics..." />;

  return (
    <section className="analytics-page production-analytics">
      <div className="analytics-page-intro production-control-header">
        <div className="production-control-title">
          <div className="production-control-icon" aria-hidden="true"><ChartBar size={22} weight="bold" /></div>
          <div>
            <p className="dashboard-eyebrow">Production / Decision support</p>
            <h3>Production Performance Analytics</h3>
            <p>Output, efficiency, downtime, and machine contribution across the selected period.</p>
          </div>
        </div>
        <div className="production-heading-actions">
          <span className="production-period-badge">
            <CalendarBlank size={14} />
            {appliedFilters.start_date} — {appliedFilters.end_date}
          </span>
          <span className="analytics-record-count">{number(data?.meta?.record_count)} records</span>
          <button type="button" className="production-export-button" onClick={exportCSV} disabled={!machines.length} data-testid="production-export-csv">
            <FileText size={15} weight="bold" /> Export CSV
          </button>
        </div>
      </div>

      <div className="analytics-panel production-filter-panel production-control-toolbar p-5">
        <div className="production-toolbar-heading">
          <div>
            <span className="production-toolbar-kicker">Analysis controls</span>
            <p>Refine the production period and operating scope</p>
          </div>
          {loading && <span className="production-live-indicator">Updating…</span>}
        </div>
        <div className="production-filter-grid">
          <label>
            <span>Date from</span>
            <input data-testid="production-start-date" type="date" value={filters.start_date} onChange={(event) => updateFilter('start_date', event.target.value)} />
          </label>
          <label>
            <span>Date to</span>
            <input data-testid="production-end-date" type="date" value={filters.end_date} onChange={(event) => updateFilter('end_date', event.target.value)} />
          </label>
          <label>
            <span>Shift</span>
            <select data-testid="production-shift-filter" value={filters.shift} onChange={(event) => updateFilter('shift', event.target.value)}>
              <option value="all">All shifts</option>
              {(availableFilters.shifts || ['A', 'B', 'C']).map((value) => <option key={value} value={value}>Shift {value}</option>)}
            </select>
          </label>
          <label>
            <span>Machine group</span>
            <select data-testid="production-group-filter" value={filters.group} onChange={(event) => updateFilter('group', event.target.value)}>
              <option value="all">All groups</option>
              {(availableFilters.groups || []).map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>
            <span>Article</span>
            <select data-testid="production-article-filter" value={filters.article} onChange={(event) => updateFilter('article', event.target.value)}>
              <option value="all">All articles</option>
              {(availableFilters.articles || []).map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>
            <span>Loom</span>
            <select data-testid="production-machine-filter" value={filters.machine} onChange={(event) => updateFilter('machine', event.target.value)}>
              <option value="all">All looms</option>
              {(availableFilters.machines || []).map((value) => <option key={value} value={value}>L-{value}</option>)}
            </select>
          </label>
        </div>
        <div className="production-filter-actions">
          <button type="button" className="production-apply-button" onClick={applyFilters} disabled={loading} data-testid="production-apply-filters">
            {loading ? 'Loading...' : 'Apply Filters'}
          </button>
          <button type="button" className="production-reset-button" onClick={resetFilters} data-testid="production-reset-filters">
            <ArrowClockwise size={14} /> Reset
          </button>
          {loading && <span className="production-loading-note">Updating analytics…</span>}
        </div>
        {error && <p className="production-error" role="alert">{error}</p>}
      </div>

      <div className="production-metric-grid">
        <MetricCard label="Fabric produced" value={number(summary.total_meters, 1)} unit="m" detail={`${number(summary.active_looms)} active looms`} tone="teal" />
        <MetricCard label="Average efficiency" value={percent(summary.avg_efficiency)} detail={`${number(summary.avg_rpm)} average RPM`} tone="blue" />
        <MetricCard label="Total picks" value={number(summary.total_picks)} detail={`${number(summary.running_hours, 1)} running hours`} tone="amber" />
        <MetricCard label="Total stops" value={number(summary.total_stops)} detail={`${percent(summary.availability)} availability`} tone="red" />
        <MetricCard label="Best machine" value={summary.top_machine || '—'} detail="Highest fabric contribution" tone="purple" />
        <MetricCard label="Top article" value={summary.top_article || '—'} detail="Highest fabric contribution" tone="slate" />
      </div>

      {!machines.length ? (
        <div className="analytics-panel production-empty-state p-10 text-center">
          <h4>No production data for these filters</h4>
          <p>Try a wider date range or reset the machine and article filters.</p>
        </div>
      ) : (
        <>
          <div className="production-chart-grid production-chart-grid-wide">
            <div className="analytics-panel p-5">
              <div className="production-panel-heading"><div><h4>Daily output and efficiency</h4><p>Fabric volume against average loom efficiency.</p></div></div>
              <ReactEChartsCore echarts={echarts} option={trendOption} notMerge style={{ height: 330 }} />
            </div>
            <div className="analytics-panel p-5">
              <div className="production-panel-heading"><div><h4>Shift comparison</h4><p>Find the shift carrying the strongest output.</p></div></div>
              <ReactEChartsCore echarts={echarts} option={shiftOption} notMerge style={{ height: 330 }} />
            </div>
          </div>

          <div className="production-chart-grid production-chart-grid-wide">
            <div className="analytics-panel p-5">
              <div className="production-panel-heading"><div><h4>Daily downtime</h4><p>Hours stopped across all filtered looms, by production date.</p></div></div>
              <ReactEChartsCore echarts={echarts} option={downtimeOption} notMerge style={{ height: 300 }} />
            </div>
            <div className="analytics-panel p-5 production-downtime-note">
              <p className="dashboard-eyebrow">Downtime context</p>
              <h4>{number(summary.total_stops)} recorded stops</h4>
              <p>{number(summary.running_hours, 1)} hours of loom operation in the selected period, with {percent(summary.availability)} availability.</p>
              <div className="production-stop-list">
                {stopReasons.length ? stopReasons.map((item) => (
                  <div className="production-stop-row" key={item.name}>
                    <div><span className={`production-stop-dot production-stop-${item.name.toLowerCase()}`} />{item.name}</div>
                    <strong>{number(item.stops)}</strong>
                  </div>
                )) : <p className="text-sm text-slate-500">No stop reasons recorded.</p>}
              </div>
            </div>
          </div>

          <div className="production-chart-grid">
            <div className="analytics-panel p-5">
              <div className="production-panel-heading">
                <div><h4>Machine contribution</h4><p>Top ten looms for the selected metric.</p></div>
                <select aria-label="Machine ranking metric" value={rankingMetric} onChange={(event) => setRankingMetric(event.target.value)} data-testid="production-ranking-metric">
                  <option value="total_meters">Fabric</option>
                  <option value="avg_efficiency">Efficiency</option>
                  <option value="total_stops">Stops</option>
                </select>
              </div>
              <ReactEChartsCore echarts={echarts} option={rankingOption} notMerge style={{ height: 340 }} />
            </div>
            <div className="analytics-panel p-5">
              <div className="production-panel-heading"><div><h4>Article mix</h4><p>Fabric output by article.</p></div></div>
              <ReactEChartsCore echarts={echarts} option={articleOption} notMerge style={{ height: 340 }} />
            </div>
          </div>

          <div className="production-detail-grid">
            <div className="analytics-panel overflow-hidden">
              <div className="production-table-heading"><div><h4>Machine detail</h4><p>Sorted by fabric contribution.</p></div><span>{number(machines.length)} looms</span></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead><tr><th>Loom</th><th>Group</th><th>Article</th><th>Fabric</th><th>Efficiency</th><th>Stops</th><th>Availability</th></tr></thead>
                  <tbody>
                    {machines.slice(0, 12).map((item) => (
                      <tr key={item.machine}>
                        <td className="font-bold text-teal-700">{item.loom_number}</td>
                        <td>{item.group}</td>
                        <td>{item.article}</td>
                        <td className="font-mono">{number(item.total_meters, 1)} m</td>
                        <td className="font-mono">{percent(item.avg_efficiency)}</td>
                        <td className="font-mono text-red-600">{number(item.total_stops)}</td>
                        <td className="font-mono">{percent(item.availability)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default ProductionAnalyticsScreen;
