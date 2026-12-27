import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Download, Filter, Users } from 'lucide-react';
import LoadingScreen from '../../components/LoadingScreen';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function WeaverEfficiencyReport({ data, loading: parentLoading }) {
  const today = new Date().toISOString().split('T')[0];
  const defaultStartDate = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const [filters, setFilters] = useState({ startDate: defaultStartDate, endDate: today, shift: 'all' });
  const [appliedFilters, setAppliedFilters] = useState({ startDate: defaultStartDate, endDate: today, shift: 'all' });
  const [weaverList, setWeaverList] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchWeaverReport = async () => {
      setLoading(true);
      try {
        const response = await axios.get(
          `${API_URL}/api/reports/weaver?start_date=${appliedFilters.startDate}&end_date=${appliedFilters.endDate}&shift=${appliedFilters.shift}`,
          { withCredentials: true }
        );
        const list = response.data.weaver_report || [];
        setWeaverList(list);
      } catch (err) {
        console.error('Failed to fetch weaver report:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchWeaverReport();
  }, [appliedFilters]);

  const handleApply = () => {
    if (filters.startDate > filters.endDate) return;
    setAppliedFilters({ ...filters });
  };

  const filteredList = appliedFilters.shift === 'all'
    ? weaverList
    : weaverList.filter(w => w.shift === appliedFilters.shift);

  const reportDates = [...new Set(filteredList.map((item) => item.date).filter(Boolean))].sort();
  const weaversById = new Map();
  filteredList.forEach((item) => {
    const name = item.weaver_name || item.name || 'Unknown Weaver';
    const key = String(item.weaver_id ?? item.employee_id ?? name);
    const weaver = weaversById.get(key) || { name, employeeId: item.employee_id || '—', dailyEfficiencies: new Map() };
    const efficiency = Number(item.avg_weaver_efficiency ?? item.avg_efficiency ?? item.efficiency);
    if (item.date && Number.isFinite(efficiency)) {
      const values = weaver.dailyEfficiencies.get(item.date) || [];
      values.push(efficiency);
      weaver.dailyEfficiencies.set(item.date, values);
    }
    weaversById.set(key, weaver);
  });
  const weaverRows = [...weaversById.values()];
  const efficiencyValues = weaverRows.flatMap((weaver) => reportDates.flatMap((date) => {
    const values = weaver.dailyEfficiencies.get(date) || [];
    return values.length ? [values.reduce((sum, value) => sum + value, 0) / values.length] : [];
  }));
  const overallAvg = efficiencyValues.length > 0
    ? (efficiencyValues.reduce((sum, value) => sum + value, 0) / efficiencyValues.length).toFixed(1)
    : '0.0';

  const exportCSV = () => {
    if (filteredList.length === 0) {
      alert('No data to export');
      return;
    }

    const headers = ['Weaver Name', 'Employee ID', ...reportDates];
    const rows = weaverRows.map((weaver) => [
      weaver.name,
      weaver.employeeId,
      ...reportDates.map((date) => {
        const values = weaver.dailyEfficiencies.get(date) || [];
        return values.length ? `${(values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)}%` : '—';
      }),
    ]);

    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weaver-efficiency-${appliedFilters.startDate}-to-${appliedFilters.endDate}.csv`;
    a.click();
  };

  if (loading || parentLoading) return <LoadingScreen label="Loading weaver report..." />;

  return (
    <div className="analytics-page space-y-5">
      <section className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <Filter size={16} className="text-blue-700" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">Report Filters</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto_auto] xl:items-end">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">From date</label>
            <input
              type="date"
              value={filters.startDate}
              max={filters.endDate}
              onChange={(e) => setFilters({...filters, startDate: e.target.value})}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">To date</label>
            <input
              type="date"
              value={filters.endDate}
              min={filters.startDate}
              onChange={(e) => setFilters({...filters, endDate: e.target.value})}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Shift</label>
            <select
              value={filters.shift}
              onChange={(e) => setFilters({...filters, shift: e.target.value})}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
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
              className="w-full rounded-md bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 xl:min-w-32"
            >
              {loading ? 'Loading...' : 'Apply'}
            </button>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={exportCSV}
              disabled={!filteredList.length}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-emerald-700 bg-white px-4 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:cursor-not-allowed disabled:opacity-50 xl:min-w-36"
            >
              <Download size={15} aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 border-t-4 border-t-blue-700 bg-white p-4 shadow-sm sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">Operations / Workforce</p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">Weaver Efficiency</h1>
          <p className="mt-1 text-sm text-slate-600">
            {reportDates.length ? `${reportDates.length} reporting day${reportDates.length === 1 ? '' : 's'}` : 'No reporting days'}
            <span className="mx-2 text-slate-300">|</span>
            {appliedFilters.shift === 'all' ? 'All shifts' : `Shift ${appliedFilters.shift}`}
          </p>
        </div>
        <div className="flex items-center gap-5 border-t border-slate-100 pt-3 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Users size={14} aria-hidden="true" />
              Weavers
            </div>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">{weaverRows.length}</p>
          </div>
          <div className="border-l border-slate-200 pl-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Average efficiency</p>
            <p className={`mt-1 font-mono text-2xl font-bold tabular-nums ${Number(overallAvg) >= 85 ? 'text-emerald-700' : Number(overallAvg) >= 70 ? 'text-amber-700' : 'text-rose-700'}`}>{overallAvg}%</p>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Daily performance</h2>
            <p className="mt-0.5 text-xs text-slate-500">Daily average per weaver, across selected shifts</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] font-medium text-slate-600" aria-label="Efficiency thresholds">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />On target: 85%+</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />Watch: 70-84.9%</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-rose-600" />Below: &lt;70%</span>
          </div>
        </div>
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full min-w-max border-collapse text-left text-sm">
            <caption className="sr-only">Weaver names by row and efficiency by date column</caption>
            <thead className="sticky top-0 z-20 bg-slate-800 text-white">
              <tr>
                <th scope="col" className="sticky left-0 z-30 w-56 min-w-56 bg-slate-800 px-4 py-3 text-xs font-semibold uppercase tracking-wide">Weaver</th>
                <th scope="col" className="sticky left-56 z-30 min-w-32 bg-slate-800 px-4 py-3 text-xs font-semibold uppercase tracking-wide">Employee ID</th>
                {reportDates.map((date) => <th scope="col" key={date} title={date} className="min-w-28 border-l border-slate-700 px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide">{new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs">
              {weaverRows.length ? weaverRows.map((weaver) => (
                <tr key={`${weaver.employeeId}-${weaver.name}`} className="group transition-colors hover:bg-sky-50">
                  <th scope="row" className="sticky left-0 z-10 w-56 min-w-56 border-r border-slate-100 bg-white px-4 py-3 text-left font-sans text-sm font-semibold text-slate-900 group-hover:bg-sky-50">{weaver.name}</th>
                  <td className="sticky left-56 z-10 border-r border-slate-100 bg-white px-4 py-3 font-mono text-xs text-slate-500 group-hover:bg-sky-50">{weaver.employeeId}</td>
                  {reportDates.map((date) => {
                    const values = weaver.dailyEfficiencies.get(date) || [];
                    const efficiency = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
                    const color = efficiency == null ? 'text-slate-400' : efficiency >= 85 ? 'bg-emerald-50 text-emerald-800' : efficiency >= 70 ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-800';
                    return <td key={date} className="border-l border-slate-100 px-3 py-2.5 text-right"><span className={`inline-flex min-w-[68px] justify-end rounded-sm px-2 py-1 font-bold tabular-nums ${color}`}>{efficiency == null ? '—' : `${efficiency.toFixed(1)}%`}</span></td>;
                  })}
                </tr>
              )) : (
                <tr><td colSpan={reportDates.length + 2} className="px-4 py-12 text-center font-sans text-sm text-slate-500">No weaver efficiency data found for this date range.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default WeaverEfficiencyReport;
