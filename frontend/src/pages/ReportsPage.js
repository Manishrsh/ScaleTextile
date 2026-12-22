import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import LoadingScreen from '../components/LoadingScreen';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';
const reports = [
  { id: 'machine', name: 'Machine Performance Report', endpoint: '/api/reports/machine' },
  { id: 'production', name: 'Production Monitoring Report', endpoint: '/api/reports/production' },
  { id: 'shift-production', name: 'Shift Production Report', endpoint: '/api/reports/shift-production' },
  { id: 'weaver', name: 'Weaver Efficiency Report', endpoint: '/api/reports/weaver' },
  { id: 'long-stops', name: 'Long Stops Report', endpoint: '/api/reports/long-stops' },
  { id: 'employee', name: 'Employee Report', endpoint: '/api/reports/employee' },
  { id: 'power', name: 'Power Report', endpoint: '/api/reports/power' },
  { id: 'article-production', name: 'Article Production & Client Readiness', endpoint: '/api/reports/article-production' },
  { id: 'daily', name: 'Daily Production Summary', endpoint: '/api/reports/daily' },
  { id: 'weekly', name: 'Weekly Production Summary', endpoint: '/api/reports/weekly' },
  { id: 'monthly', name: 'Monthly Production Summary', endpoint: '/api/reports/monthly' }
];

function ReportsPage({ initialReport = 'article-production', fixedReport = false }) {
  const [activeReport, setActiveReport] = useState(initialReport);
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dateRange, setDateRange] = useState({
    start_date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0]
  });
  const [appliedFilters, setAppliedFilters] = useState({
    report: initialReport,
    start_date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0]
  });

  useEffect(() => {
    setActiveReport(initialReport);
    setAppliedFilters((current) => ({ ...current, report: initialReport }));
  }, [initialReport]);

  const generateReport = useCallback(async () => {
    setLoading(true);
    try {
      const report = reports.find(r => r.id === appliedFilters.report);
      const response = await axios.get(
        `${API_URL}${report.endpoint}?start_date=${appliedFilters.start_date}&end_date=${appliedFilters.end_date}`,
        { withCredentials: true }
      );
      setReportData(response.data);
    } catch (error) {
      console.error('Failed to generate report:', error);
    } finally {
      setLoading(false);
    }
  }, [appliedFilters]);

  useEffect(() => {
    generateReport();
  }, [generateReport]);

  const applyFilters = () => {
    if (!dateRange.start_date || !dateRange.end_date || dateRange.start_date > dateRange.end_date) return;
    setAppliedFilters({
      report: activeReport,
      ...dateRange
    });
  };

  const exportCSV = () => {
    if (!reportData) return;
    let headers = [];
    let rows = [];

    if (appliedFilters.report === 'article-production') {
      const list = reportData.article_production_report || [];
      headers = ['Article', 'Fabric Produced (m)', 'Total Picks', 'Average Efficiency %', 'Looms Used', 'Shifts', 'Stops'];
      rows = list.map(i => [i.article, i.total_meters, i.total_picks, `${i.avg_efficiency}%`, i.loom_count, (i.shifts || []).join('; '), i.total_stops]);
    } else if (['daily', 'weekly', 'monthly'].includes(appliedFilters.report)) {
      const list = reportData.production_report || [];
      headers = ['Period', 'Total Picks', 'Fabric Produced (m)', 'Average Efficiency %', 'Average Speed (RPM)', 'Active Looms', 'Stops', 'Run Hours'];
      rows = list.map(i => [i.period, i.total_picks, i.total_meters, `${i.avg_efficiency}%`, i.avg_speed, i.active_machines, i.total_stops, i.run_hours]);
    } else if (appliedFilters.report === 'machine') {
      const list = reportData.machine_report || [];
      headers = ['Loom Number', 'Article', 'Speed (RPM)', 'Efficiency %', 'Total Picks', 'Meters (m)', 'Total Stops', 'Warp Stops', 'Filling Stops', 'Other Stops', 'Run (Hours)'];
      rows = list.map(i => [i.loom_number, i.article, i.speed, `${i.efficiency}%`, i.total_picks, i.total_meters, i.stops, i.warp_stops, i.filling_stops, i.other_stops, i.run_hours]);
    } else if (appliedFilters.report === 'production') {
      const list = reportData.production_report || [];
      headers = ['Date', 'Shift', 'Total Picks', 'Meters (m)', 'Avg Efficiency %', 'Avg RPM', 'Total Stops', 'Run (Hours)'];
      rows = list.map(i => [i.date, i.shift, i.total_picks, i.total_meters, `${i.avg_efficiency}%`, i.avg_speed, i.total_stops, i.run_hours]);
    } else if (appliedFilters.report === 'shift-production') {
      const list = reportData.shift_report || [];
      headers = ['Shift', 'Active Machines', 'Total Picks', 'Meters (m)', 'Avg Efficiency %', 'Total Stops', 'Run (Hours)'];
      rows = list.map(i => [i.shift, i.machines_active, i.total_picks, i.total_meters, `${i.avg_efficiency}%`, i.total_stops, i.run_hours]);
    } else if (appliedFilters.report === 'weaver') {
      const list = reportData.weaver_report || [];
      const dates = [...new Set(list.map(item => item.date).filter(Boolean))].sort();
      const byWeaver = new Map();
      list.forEach(item => {
        const name = item.weaver_name || item.name || 'Unknown Weaver';
        const key = `${item.weaver_id ?? item.employee_id ?? name}`;
        const entry = byWeaver.get(key) || { name, employeeId: item.employee_id || '', values: new Map() };
        const value = Number(item.avg_weaver_efficiency ?? item.avg_efficiency ?? item.efficiency);
        if (item.date && Number.isFinite(value)) {
          const values = entry.values.get(item.date) || [];
          values.push(value);
          entry.values.set(item.date, values);
        }
        byWeaver.set(key, entry);
      });
      headers = ['Weaver Name', 'Employee ID', ...dates];
      rows = [...byWeaver.values()].map(weaver => [
        weaver.name,
        weaver.employeeId,
        ...dates.map(date => {
          const values = weaver.values.get(date) || [];
          return values.length ? `${(values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)}%` : '—';
        }),
      ]);
    } else if (appliedFilters.report === 'long-stops') {
      const list = reportData.long_stops_report || [];
      headers = ['Loom Number', 'Date', 'Shift', 'Start Time', 'End Time', 'Duration (Min)', 'Reason'];
      rows = list.map(i => [i.loom_number, i.date, i.shift, i.start_time, i.end_time, i.duration_minutes, i.reason]);
    }

    if (!rows.length) return alert('No data to export');

    const csvContent = [headers, ...rows].map(row => row.map((cell) => {
      const value = String(cell ?? '');
      const safeValue = /^[\s]*[=+@-]/.test(value) ? `'${value}` : value;
      return `"${safeValue.replace(/"/g, '""')}"`;
    }).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${appliedFilters.report}_report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-sm">
        <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Report Configuration</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Report Type</label>
            <select
              value={activeReport}
              onChange={(e) => setActiveReport(e.target.value)}
              disabled={fixedReport}
              aria-label="Report type"
              className="w-full rounded-md border border-gray-300 px-4 py-2 text-sm font-medium focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50 disabled:text-slate-700"
            >
              {reports.map(report => (
                <option key={report.id} value={report.id}>{report.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">From Date</label>
            <input
              type="date"
              value={dateRange.start_date}
              max={dateRange.end_date}
              onChange={(e) => setDateRange({ ...dateRange, start_date: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">To Date</label>
            <input
              type="date"
              value={dateRange.end_date}
              min={dateRange.start_date}
              onChange={(e) => setDateRange({ ...dateRange, end_date: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>
        </div>
        <div className="mt-4 flex gap-4">
          <button
            onClick={applyFilters}
            disabled={loading || !dateRange.start_date || !dateRange.end_date || dateRange.start_date > dateRange.end_date}
            className="px-6 py-2.5 text-white rounded-md font-semibold text-sm transition-colors shadow-sm disabled:opacity-50"
            style={{ backgroundColor: 'rgb(29, 78, 216)' }}
          >
            {loading ? 'Loading...' : 'Apply Filter'}
          </button>
          {reportData && (
            <button
              onClick={exportCSV}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md font-semibold text-sm transition-colors shadow-sm"
            >
              Export CSV
            </button>
          )}
        </div>
      </div>

      {/* Report Display */}
      {loading ? (
        <LoadingScreen label="Loading report data..." />
      ) : reportData ? (
        <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-sm overflow-x-auto">
          <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-3">
            <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>
              {reports.find(r => r.id === appliedFilters.report)?.name}
            </h3>
            <span className="text-xs text-gray-500 font-mono">
              {appliedFilters.report === 'weaver'
                ? 'Efficiency Source: weaver_efficiency_summary · refreshes every 2 hours'
                : appliedFilters.report === 'article-production'
                  ? 'Production Source: daily_shift_summary'
                  : 'Live Data Source: raw_data'}
            </span>
          </div>
          <ReportContent type={appliedFilters.report} data={reportData} />
        </div>
      ) : null}
    </div>
  );
}

function ArticleMetric({ label, value }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-xl font-semibold tracking-tight text-slate-900">{value}</p>
    </div>
  );
}

function ReportContent({ type, data }) {
  if (type === 'article-production') {
    const report = data.article_production_report || [];
    const totalMeters = report.reduce((sum, item) => sum + (Number(item.total_meters) || 0), 0);
    const totalStops = report.reduce((sum, item) => sum + (Number(item.total_stops) || 0), 0);
    const efficiencyRows = report.filter((item) => Number(item.avg_efficiency) > 0);
    const averageEfficiency = efficiencyRows.length
      ? efficiencyRows.reduce((sum, item) => sum + Number(item.avg_efficiency), 0) / efficiencyRows.length
      : 0;

    return (
      <div className="flex flex-col gap-5">
        <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
          A shareable production summary by fabric article. Use it to discuss actual output and production health;
          customer orders, committed quantities, and delivery dates are not tracked in this report.
        </p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <ArticleMetric label="Articles produced" value={report.length} />
          <ArticleMetric label="Fabric produced" value={`${totalMeters.toLocaleString(undefined, { maximumFractionDigits: 1 })} m`} />
          <ArticleMetric label="Average efficiency" value={`${averageEfficiency.toFixed(1)}%`} />
          <ArticleMetric label="Stops recorded" value={totalStops.toLocaleString()} />
        </div>
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Fabric production and efficiency grouped by article</caption>
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Article</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Fabric (m)</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Total picks</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Avg efficiency</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Looms</th>
                <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Shifts</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Stops</th>
                <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Production health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.length ? report.map((item) => {
                const efficiency = Number(item.avg_efficiency) || 0;
                const health = efficiency >= 85
                  ? { label: 'On track', style: 'bg-emerald-50 text-emerald-700' }
                  : efficiency >= 70
                    ? { label: 'Monitor', style: 'bg-amber-50 text-amber-800' }
                    : { label: 'Needs review', style: 'bg-rose-50 text-rose-700' };
                return (
                  <tr key={item.article} className="hover:bg-slate-50">
                    <th scope="row" className="px-4 py-3 font-semibold text-slate-900">{item.article}</th>
                    <td className="px-4 py-3 text-right font-mono">{Number(item.total_meters || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                    <td className="px-4 py-3 text-right font-mono">{Number(item.total_picks || 0).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-mono">{efficiency.toFixed(1)}%</td>
                    <td className="px-4 py-3 text-right font-mono">{item.loom_count || 0}</td>
                    <td className="px-4 py-3">{item.shifts?.length ? item.shifts.join(', ') : '—'}</td>
                    <td className="px-4 py-3 text-right font-mono">{Number(item.total_stops || 0).toLocaleString()}</td>
                    <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${health.style}`}>{health.label}</span></td>
                  </tr>
                );
              }) : (
                <tr><td colSpan="8" className="px-4 py-10 text-center text-sm text-slate-500">No article production found for this date range.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">Health guide: 85%+ on track · 70–84.9% monitor · below 70% needs review. Efficiency is a production signal, not a delivery commitment.</p>
      </div>
    );
  }

  if (['daily', 'weekly', 'monthly'].includes(type)) {
    const report = data.production_report || [];
    const periodLabel = type === 'daily' ? 'Date' : type === 'weekly' ? 'Week' : 'Month';
    return (
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{periodLabel} production output and efficiency</caption>
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold text-slate-700">{periodLabel}</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Picks</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Fabric (m)</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Avg efficiency</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Avg speed (RPM)</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Active looms</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Stops</th>
              <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">Run hours</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {report.length ? report.map((item) => (
              <tr key={item.period} className="hover:bg-slate-50">
                <th scope="row" className="px-4 py-3 font-semibold text-slate-900">{item.period}</th>
                <td className="px-4 py-3 text-right font-mono">{Number(item.total_picks || 0).toLocaleString()}</td>
                <td className="px-4 py-3 text-right font-mono">{Number(item.total_meters || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                <td className="px-4 py-3 text-right font-mono">{Number(item.avg_efficiency || 0).toFixed(1)}%</td>
                <td className="px-4 py-3 text-right font-mono">{Number(item.avg_speed || 0).toLocaleString()}</td>
                <td className="px-4 py-3 text-right font-mono">{Number(item.active_machines || 0)}</td>
                <td className="px-4 py-3 text-right font-mono">{Number(item.total_stops || 0).toLocaleString()}</td>
                <td className="px-4 py-3 text-right font-mono">{Number(item.run_hours || 0).toFixed(1)}</td>
              </tr>
            )) : <tr><td colSpan="8" className="px-4 py-10 text-center text-slate-500">No production data found for this date range.</td></tr>}
          </tbody>
        </table>
      </div>
    );
  }

  if (type === 'machine') {
    const report = data.machine_report || [];
    return (
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="px-4 py-3 font-semibold text-gray-700">Loom</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Article</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Speed (RPM)</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Efficiency</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Total Picks</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Meters (m)</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Stops</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Warp Breaks</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Filling Breaks</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Run Time (Hrs)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-mono text-xs">
          {report.map((item, idx) => (
            <tr key={idx} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-bold text-blue-600">{item.loom_number}</td>
              <td className="px-4 py-3 font-sans text-gray-800 font-medium">{item.article}</td>
              <td className="px-4 py-3">{item.speed}</td>
              <td className="px-4 py-3 font-bold text-emerald-600">{item.efficiency}%</td>
              <td className="px-4 py-3 font-bold">{item.total_picks ? item.total_picks.toLocaleString() : 0}</td>
              <td className="px-4 py-3 font-bold text-blue-800">{item.total_meters || item.meters || 0} m</td>
              <td className="px-4 py-3 text-red-600 font-bold">{item.stops}</td>
              <td className="px-4 py-3">{item.warp_stops}</td>
              <td className="px-4 py-3">{item.filling_stops}</td>
              <td className="px-4 py-3">{item.run_hours} h</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (type === 'production') {
    const report = data.production_report || [];
    return (
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="px-4 py-3 font-semibold text-gray-700">Date</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Shift</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Total Picks</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Fabric Length (m)</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Avg Efficiency</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Avg Speed (RPM)</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Total Stops</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Run Time (Hrs)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-mono text-xs">
          {report.map((item, idx) => (
            <tr key={idx} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-bold text-gray-800">{item.date || item._id?.date}</td>
              <td className="px-4 py-3 font-bold text-blue-600">{item.shift || item._id?.shift}</td>
              <td className="px-4 py-3 font-bold">{item.total_picks ? item.total_picks.toLocaleString() : 0}</td>
              <td className="px-4 py-3 font-bold text-emerald-600">{item.total_meters || 0} m</td>
              <td className="px-4 py-3 font-bold text-blue-700">{item.avg_efficiency}%</td>
              <td className="px-4 py-3">{item.avg_speed}</td>
              <td className="px-4 py-3 text-red-600 font-bold">{item.total_stops}</td>
              <td className="px-4 py-3">{item.run_hours} h</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (type === 'shift-production') {
    const report = data.shift_report || [];
    return (
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="px-4 py-3 font-semibold text-gray-700">Shift</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Active Looms</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Total Picks</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Fabric Length (m)</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Avg Efficiency</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Total Stops</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Run Time (Hrs)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-mono text-xs">
          {report.map((item, idx) => (
            <tr key={idx} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-bold text-blue-600 text-sm">Shift {item.shift}</td>
              <td className="px-4 py-3 font-bold">{item.machines_active}</td>
              <td className="px-4 py-3 font-bold">{item.total_picks ? item.total_picks.toLocaleString() : 0}</td>
              <td className="px-4 py-3 font-bold text-emerald-600">{item.total_meters || 0} m</td>
              <td className="px-4 py-3 font-bold text-blue-700">{item.avg_efficiency}%</td>
              <td className="px-4 py-3 text-red-600 font-bold">{item.total_stops}</td>
              <td className="px-4 py-3">{item.run_hours} h</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (type === 'weaver') {
    const report = data.weaver_report || [];
    const dates = [...new Set(report.map((item) => item.date).filter(Boolean))].sort();
    const byWeaver = new Map();
    report.forEach((item) => {
      const name = item.weaver_name || item.name || 'Unknown Weaver';
      const key = String(item.weaver_id ?? item.employee_id ?? name);
      const weaver = byWeaver.get(key) || { name, employeeId: item.employee_id || '—', dailyEfficiencies: new Map() };
      const efficiency = Number(item.avg_weaver_efficiency ?? item.avg_efficiency ?? item.efficiency);
      if (item.date && Number.isFinite(efficiency)) {
        const values = weaver.dailyEfficiencies.get(item.date) || [];
        values.push(efficiency);
        weaver.dailyEfficiencies.set(item.date, values);
      }
      byWeaver.set(key, weaver);
    });
    const weavers = [...byWeaver.values()];
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-slate-600">Each cell shows the average recorded efficiency for that weaver on that date. Multiple shift records for the same day are averaged.</p>
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Weaver names by row and daily efficiency by date column</caption>
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th scope="col" className="sticky left-0 z-10 min-w-48 bg-slate-50 px-4 py-3 font-semibold text-slate-700">Weaver Name</th>
                <th scope="col" className="min-w-32 px-4 py-3 font-semibold text-slate-700">Employee ID</th>
                {dates.map((date) => <th scope="col" key={date} className="min-w-28 px-4 py-3 text-right font-semibold text-slate-700">{date}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {weavers.length ? weavers.map((weaver) => (
                <tr key={weaver.employeeId + weaver.name} className="hover:bg-slate-50">
                  <th scope="row" className="sticky left-0 bg-white px-4 py-3 font-semibold text-slate-900">{weaver.name}</th>
                  <td className="px-4 py-3 font-mono text-slate-600">{weaver.employeeId}</td>
                  {dates.map((date) => {
                    const values = weaver.dailyEfficiencies.get(date) || [];
                    const efficiency = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
                    return <td key={date} className={`px-4 py-3 text-right font-mono font-semibold ${efficiency == null ? 'text-slate-400' : efficiency >= 85 ? 'text-emerald-700' : efficiency >= 70 ? 'text-amber-700' : 'text-rose-700'}`}>{efficiency == null ? '—' : `${efficiency.toFixed(1)}%`}</td>;
                  })}
                </tr>
              )) : <tr><td colSpan={dates.length + 2} className="px-4 py-10 text-center text-slate-500">No weaver efficiency data found for this date range.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (type === 'long-stops') {
    const report = data.long_stops_report || [];
    return (
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="px-4 py-3 font-semibold text-gray-700">Loom</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Date</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Shift</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Start Time</th>
            <th className="px-4 py-3 font-semibold text-gray-700">End Time</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Duration</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Reason</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-mono text-xs">
          {report.map((item, idx) => (
            <tr key={idx} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-bold text-blue-600">{item.loom_number}</td>
              <td className="px-4 py-3 text-gray-800">{item.date}</td>
              <td className="px-4 py-3">{item.shift}</td>
              <td className="px-4 py-3">{item.start_time}</td>
              <td className="px-4 py-3">{item.end_time}</td>
              <td className="px-4 py-3 font-bold text-red-600">{item.duration_minutes} mins</td>
              <td className="px-4 py-3 font-sans font-medium text-gray-700">{item.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (type === 'power') {
    const report = data.power_report || [];
    return (
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="px-4 py-3 font-semibold text-gray-700">Date</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Total kWh</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Unit Cost (₹)</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Total Cost (₹)</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Picks / kWh</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-mono text-xs">
          {report.map((item, idx) => (
            <tr key={idx} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-bold text-gray-800">{item.date || item._id}</td>
              <td className="px-4 py-3 font-bold text-blue-600">{item.total_kwh} kWh</td>
              <td className="px-4 py-3">₹{item.unit_cost || 7.5}</td>
              <td className="px-4 py-3 font-bold text-emerald-600">₹{(item.total_cost || (item.total_kwh * 7.5)).toLocaleString()}</td>
              <td className="px-4 py-3 font-bold text-blue-800">{item.picks_per_kwh ? item.picks_per_kwh.toLocaleString() : 'N/A'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (type === 'employee') {
    const report = data.employee_report || [];
    return (
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="px-4 py-3 font-semibold text-gray-700">Employee Name</th>
            <th className="px-4 py-3 font-semibold text-gray-700">ID</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Type</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Present Days</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Total Hours</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-mono text-xs">
          {report.map((item, idx) => (
            <tr key={idx} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-sans font-bold text-gray-800">{item.name}</td>
              <td className="px-4 py-3">{item.employee_id}</td>
              <td className="px-4 py-3 font-sans capitalize">{item.type}</td>
              <td className="px-4 py-3 font-bold text-emerald-600">{item.present_days} days</td>
              <td className="px-4 py-3 font-bold">{item.total_hours} hrs</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return <p className="text-gray-500 text-sm">Select a report type above to view details.</p>;
}

export default ReportsPage;
