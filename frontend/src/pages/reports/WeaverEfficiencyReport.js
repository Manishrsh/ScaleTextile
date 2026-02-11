import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function WeaverEfficiencyReport({ data, loading: parentLoading }) {
  const [filters, setFilters] = useState({
    weekStart: getWeekStart(new Date()).toISOString().split('T')[0],
    shift: 'all'
  });
  const [efficiencyData, setEfficiencyData] = useState({});
  const [error, setError] = useState('');

  const [looms, setLooms] = useState([]);
  const [loading , setLoading] = useState(true);
  const [loadingLooms, setLoadingLooms] = useState(true);
  const [loadingEff, setLoadingEff] = useState(false);

  // Fetch looms if not provided from parent
  useEffect(() => {
    const fetchLooms = async () => {
      try {
        setLoadingLooms(true);
        const response = await axios.get(`${API_URL}/api/looms`, { withCredentials: true });
        setLooms(response.data.looms || []);
      } catch (err) {
        console.error('Failed to fetch looms:', err);
        setError('Failed to load loom data');
      } finally {
        setLoadingLooms(false);
      }
    };

    if (data?.looms && data.looms.length > 0) {
      setLooms(data.looms);
      setLoadingLooms(false);
    } else {
      fetchLooms();
    }
  }, [data?.looms]);

  // Get week start date (Monday)
  function getWeekStart(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
  }

  // Generate 7 days starting from week start
  function getDaysOfWeek(startDate) {
    const start = new Date(startDate);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      days.push(d);
    }
    return days;
  }

  // Get unique weavers from looms (with their IDs)
  const weaversMap = {};
  looms.forEach(loom => {
    if (loom.assigned_weaver_id) {
      weaversMap[loom.assigned_weaver_id._id] = {
        name: loom.assigned_weaver_id.name,
        id: loom.assigned_weaver_id._id
      };
    }
  });
  const weaverList = Object.values(weaversMap).sort((a, b) => a.name.localeCompare(b.name));

  // Fetch efficiency data for all weavers in the week
  useEffect(() => {
    const fetchEfficiencyData = async () => {
      try {
        setLoadingEff(true);
        setError('');

        const startDate = filters.weekStart;
        const endDate = new Date(filters.weekStart);
        endDate.setDate(endDate.getDate() + 6);
        const endDateStr = endDate.toISOString().split('T')[0];

        // Fetch efficiency data for each weaver
        const efficiencyPromises = weaverList.map(weaver =>
          axios.get(
            `${API_URL}/api/transactions/weaver-daily-efficiency?weaver_id=${weaver.id}&startDate=${startDate}&endDate=${endDateStr}`,
            { withCredentials: true }
          ).then(res => ({
            weaverId: weaver.id,
            data: res.data.daily_efficiency
          }))
        );

        const results = await Promise.all(efficiencyPromises);
        const efficData = {};
        results.forEach(result => {
          efficData[result.weaverId] = result.data;
        });
        setEfficiencyData(efficData);
      } catch (err) {
        console.error('Failed to fetch efficiency data:', err);
        setError('Failed to load efficiency data: ' + (err.response?.data?.error || err.message));
      } finally {
        setLoadingEff(false);
      }
    };

    if (weaverList.length > 0) {
      fetchEfficiencyData();
    }
  }, [filters.weekStart, weaverList]);

  const daysOfWeek = getDaysOfWeek(filters.weekStart);
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  // Build efficiency matrix from fetched data
  const efficiencyMatrix = weaverList.map(weaver => {
    const dailyData = efficiencyData[weaver.id] || [];
    const daily = daysOfWeek.map(date => {
      const dateStr = date.toISOString().split('T')[0];
      const dayData = dailyData.find(d => d.date === dateStr);
      return dayData ? parseFloat(dayData.efficiency) : 0;
    });
    
    const weekly = daily.length > 0
      ? (daily.reduce((a, b) => a + b, 0) / daily.length).toFixed(1)
      : 0;

    return { weaver: weaver.name, daily, weekly };
  });

  // Calculate overall stats
  const allEfficiencies = efficiencyMatrix.flatMap(w => w.daily).filter(e => e > 0);
  const overallAvg = allEfficiencies.length > 0 
    ? (allEfficiencies.reduce((a, b) => a + b, 0) / allEfficiencies.length).toFixed(1)
    : 0;
  const maxEfficiency = allEfficiencies.length > 0 ? Math.max(...allEfficiencies) : 0;
  const minEfficiency = allEfficiencies.length > 0 ? Math.min(...allEfficiencies) : 0;

  // Get efficiency color class
  const getEffColor = (eff) => {
    if (eff === 0) return 'bg-gray-50 text-gray-400';
    if (eff >= 95) return 'bg-green-100 text-green-900 font-bold';
    if (eff >= 90) return 'bg-yellow-100 text-yellow-900 font-bold';
    if (eff >= 85) return 'bg-orange-100 text-orange-900 font-bold';
    return 'bg-red-100 text-red-900 font-bold';
  };

  const exportCSV = () => {
    if (efficiencyMatrix.length === 0) {
      alert('No data to export');
      return;
    }

    const headers = ['Weaver', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Weekly Avg'];
    const rows = efficiencyMatrix.map(item => [
      item.weaver,
      ...item.daily.map(d => (d > 0 ? d.toFixed(1) : '-')),
      parseFloat(item.weekly) > 0 ? item.weekly : '-'
    ]);

    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weaver-efficiency-weekly-${filters.weekStart}.csv`;
    a.click();
  };

  const exportPDF = () => {
    alert('PDF export - Integration with jsPDF library needed');
  };

  // Show large spinner only when parent or looms are loading and we have no weaver data yet
  if ((parentLoading || loadingLooms) && weaverList.length === 0) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Error Message */}
      {error && (
        <div className="bg-red-50 text-red-800 p-4 rounded-lg">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <h3 className="text-sm font-bold text-gray-700 mb-4">FILTERS</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Week Starting</label>
            <input
              type="date"
              value={filters.weekStart}
              onChange={(e) => setFilters({...filters, weekStart: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
              disabled={loading}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Shift</label>
            <select
              value={filters.shift}
              onChange={(e) => setFilters({...filters, shift: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
              disabled={loading}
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
              disabled={loading}
              className="flex-1 px-4 py-2 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Export CSV
            </button>
            <button
              onClick={exportPDF}
              disabled={loading}
              className="flex-1 px-4 py-2 bg-red-600 text-white rounded-md text-sm font-medium hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Export PDF
            </button>
          </div>
        </div>
      </div>

      {/* Week Display Info */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-200 p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-600">WEEK OF</p>
            <p className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>
              {new Date(filters.weekStart).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - {
                new Date(new Date(filters.weekStart).setDate(new Date(filters.weekStart).getDate() + 6))
                  .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
              }
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-600">OVERALL AVG EFFICIENCY</p>
            <p className="text-3xl font-bold" style={{ color: 'rgb(29, 78, 216)' }}>{overallAvg}%</p>
          </div>
        </div>
      </div>

      {/* Efficiency Grid */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className="px-4 py-3 text-left text-xs font-bold bg-slate-900 text-white sticky left-0 z-10 min-w-[140px]">Weaver</th>
                {dayNames.map((day, idx) => (
                  <th key={day} className="px-2 py-3 text-center text-xs font-bold bg-slate-900 text-white whitespace-nowrap">
                    <div className="text-sm font-bold">{day}</div>
                    <div className="text-xs text-slate-300">
                      {daysOfWeek[idx].toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })}
                    </div>
                  </th>
                ))}
                <th className="px-2 py-3 text-center text-xs font-bold bg-slate-900 text-white whitespace-nowrap">
                  <div className="text-sm font-bold">Weekly</div>
                  <div className="text-xs text-slate-300">Avg</div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {efficiencyMatrix.length > 0 ? (
                efficiencyMatrix.map((row, idx) => (
                  <tr key={row.weaver} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <td className="px-4 py-3 font-semibold text-sm border-r border-slate-200 sticky left-0 z-10 bg-inherit">
                      {row.weaver}
                    </td>
                    {row.daily.map((efficiency, dayIdx) => (
                      <td
                        key={dayIdx}
                        className={`px-2 py-3 text-center text-sm font-mono ${getEffColor(efficiency)} transition-colors hover:shadow-md`}
                      >
                        {efficiency > 0 ? efficiency.toFixed(1) + '%' : '-'}
                      </td>
                    ))}
                    <td className={`px-2 py-3 text-center text-sm font-mono font-bold ${getEffColor(parseFloat(row.weekly))}`}>
                      {parseFloat(row.weekly) > 0 ? row.weekly + '%' : '-'}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500">
                    No weaver data available for selected week
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Legend & Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-gray-700 mb-3">EFFICIENCY SCALE</h3>
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-green-100 rounded border border-green-300"></div>
              <span className="text-sm">≥95% - Excellent</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-yellow-100 rounded border border-yellow-300"></div>
              <span className="text-sm">90-94% - Good</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-orange-100 rounded border border-orange-300"></div>
              <span className="text-sm">85-89% - Average</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-red-100 rounded border border-red-300"></div>
              <span className="text-sm">&lt;85% - Needs Attention</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-gray-700 mb-3">WEEK SUMMARY</h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center border-b pb-2">
              <span className="text-sm text-gray-600">Total Weavers</span>
              <span className="text-lg font-bold">{weaverList.length}</span>
            </div>
            <div className="flex justify-between items-center border-b pb-2">
              <span className="text-sm text-gray-600">Highest Efficiency</span>
              <span className="text-lg font-bold text-green-600">{maxEfficiency > 0 ? maxEfficiency.toFixed(1) : '-'}%</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Lowest Efficiency</span>
              <span className="text-lg font-bold text-red-600">{minEfficiency > 0 ? minEfficiency.toFixed(1) : '-'}%</span>
            </div>
          </div>
        </div>
      </div>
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

export default WeaverEfficiencyReport;
