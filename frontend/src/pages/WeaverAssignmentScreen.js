import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import LoadingScreen from '../components/LoadingScreen';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';
const assignmentApi = `${API_URL}/api/transactions/weaver-assignments`;
const normalizeMachineKey = (value) => {
  if (value == null || value === '') return null;
  const text = String(value).trim();
  const digits = text.replace(/\D/g, '');
  return digits ? String(Number(digits)).padStart(2, '0') : text.toUpperCase();
};

function WeaverAssignmentScreen() {
  const today = new Date().toISOString().split('T')[0];
  const [filters, setFilters] = useState({ date: today, shift: 'A' });
  const [appliedFilters, setAppliedFilters] = useState({ date: today, shift: 'A' });
  const [shifts, setShifts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [weavers, setWeavers] = useState([]);
  const [assignments, setAssignments] = useState({});
  const [savedAssignmentRows, setSavedAssignmentRows] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [openGroupId, setOpenGroupId] = useState(null);

  const fetchData = useCallback(async (activeFilters) => {
    try {
      setLoading(true);
      const [shiftResponse, groupResponse, weaverResponse] = await Promise.all([
        axios.get(`${API_URL}/api/settings`, { withCredentials: true }),
        axios.get(`${assignmentApi}/groups`, { withCredentials: true }),
        axios.get(`${assignmentApi}/weavers`, { withCredentials: true }),
      ]);
      const shiftTimings = shiftResponse.data.settings?.shift_timings || {};
      const availableShifts = Object.entries(shiftTimings).map(([key, timing]) => {
        const shiftCode = key.replace(/^shift[_\s-]*/i, '').toUpperCase();
        return {
          id: shiftCode,
          shift_code: shiftCode,
          shift_name: timing.name || key.replace(/[_-]/g, ' '),
        };
      });
      const selectedShift = availableShifts.find((item) => item.shift_code === activeFilters.shift) || availableShifts[0];
      if (selectedShift) {
        setFilters((current) => availableShifts.some((item) => item.shift_code === current.shift) ? current : { ...current, shift: selectedShift.shift_code });
        setAppliedFilters((current) => current.shift === selectedShift.shift_code ? current : { ...current, shift: selectedShift.shift_code });
      }
      const assignmentResponse = selectedShift ? await axios.get(`${assignmentApi}/assignments`, {
        params: { date: activeFilters.date, shift_id: selectedShift.shift_code, limit: 500 }, withCredentials: true,
      }) : { data: { assignments: [] } };
      const groupByMachine = new Map();
      (groupResponse.data.groups || []).forEach((group) => {
        (group.machine_keys || []).forEach((machineKey) => groupByMachine.set(normalizeMachineKey(machineKey), String(group.id)));
      });
      const current = {};
      const savedRows = {};
      (assignmentResponse.data.assignments || []).forEach((assignment) => {
        const groupId = assignment.loom_group_id != null
          ? String(assignment.loom_group_id)
          : groupByMachine.get(normalizeMachineKey(assignment.machine_key ?? assignment.machine));
        if (!groupId) return;
        const weaverId = String(assignment.weaver_id);
        if (!current[groupId]) current[groupId] = [];
        if (!current[groupId].includes(weaverId)) current[groupId].push(weaverId);
        if (!savedRows[groupId]) savedRows[groupId] = {};
        if (!savedRows[groupId][weaverId]) savedRows[groupId][weaverId] = [];
        savedRows[groupId][weaverId].push({ id: assignment.id, effectiveFrom: assignment.effective_from });
      });
      setShifts(availableShifts); setGroups(groupResponse.data.groups || []); setWeavers(weaverResponse.data.weavers || []); setAssignments(current); setSavedAssignmentRows(savedRows);
    } catch (error) {
      console.error('Failed to fetch Weaver assignments:', error);
      setMessage(`Failed to load assignments: ${error.response?.data?.error || error.message}`);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(appliedFilters); }, [fetchData, appliedFilters]);

  const toggleWeaver = (groupId, weaverId) => {
    const key = String(groupId);
    const selectedWeaverId = String(weaverId);
    setAssignments((current) => {
      const existing = current[key] || [];
      return {
        ...current,
        [key]: existing.includes(selectedWeaverId)
          ? existing.filter((id) => id !== selectedWeaverId)
          : [...existing, selectedWeaverId],
      };
    });
  };

  const handleSave = async () => {
    try {
      setSaving(true); setMessage('');
      const selectedShift = shifts.find((item) => item.shift_code === appliedFilters.shift) || shifts[0];
      if (!selectedShift) { setMessage('No shifts are configured in Settings.'); return; }
      const requests = groups.filter((group) => (assignments[String(group.id)] || []).length).map((group) => axios.post(`${assignmentApi}/assignments`, {
        loom_group_id: group.id,
        weaver_ids: assignments[String(group.id)],
        shift_id: selectedShift.shift_code,
        assignment_date: appliedFilters.date,
        is_active: true,
        ended_at: null,
      }, { withCredentials: true }));
      const removals = Object.entries(savedAssignmentRows).flatMap(([groupId, weaversById]) => (
        Object.entries(weaversById).filter(([weaverId]) => !(assignments[groupId] || []).includes(weaverId))
          .flatMap(([, rows]) => rows.filter((row) => row.id != null && row.effectiveFrom).map((row) => axios.patch(
            `${assignmentApi}/assignments/${row.id}`,
            { is_active: false, effective_to: row.effectiveFrom },
            { withCredentials: true },
          )))
      ));
      if (!requests.length && !removals.length) { setMessage('Select at least one Weaver for a Loom Group.'); return; }
      await Promise.all([...requests, ...removals]);
      setMessage('Assignments saved. Removed Weavers are unassigned for this date; history was preserved.');
      await fetchData(appliedFilters);
    } catch (error) {
      console.error('Failed to save Weaver assignments:', error); setMessage(`Failed to save assignments: ${error.response?.data?.error || error.message}`);
    } finally { setSaving(false); }
  };

  return <div className="space-y-6">
    {message && <div className={`p-4 rounded-lg ${message.startsWith('Failed') ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800'}`}>{message}</div>}
    <div className="bg-white rounded-lg border border-slate-200 p-4"><div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
      <label className="block text-xs font-medium text-gray-500">Date<input type="date" value={filters.date} onChange={(event) => setFilters({ ...filters, date: event.target.value })} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-md text-sm" disabled={saving} /></label>
      <label className="block text-xs font-medium text-gray-500">Shift<select value={filters.shift} onChange={(event) => setFilters({ ...filters, shift: event.target.value })} className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-md text-sm" disabled={saving || loading || !shifts.length}>{shifts.map((shift) => <option key={shift.id} value={shift.shift_code}>{shift.shift_name} ({shift.shift_code})</option>)}{!shifts.length && <option value="">No shifts configured</option>}</select></label>
      <button type="button" onClick={() => setAppliedFilters({ ...filters })} disabled={loading || saving} className="w-full px-4 py-2 text-white font-medium rounded-md text-sm disabled:opacity-60" style={{ backgroundColor: 'rgb(29, 78, 216)' }}>Apply Filter</button>
    </div></div>
    <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">Assignments are made at Loom Group level. If multiple Weavers are assigned to one group, the group’s Loom status is shown for both; individual Loom production is not attributed to either Weaver.</div>
    {loading ? <LoadingScreen label="Loading assignments..." /> : <div className="bg-white rounded-lg border border-slate-200 overflow-visible"><table className="w-full"><thead className="bg-slate-50"><tr><th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Loom Group</th><th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assigned Looms</th><th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Weavers</th><th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assign Weavers</th></tr></thead><tbody className="divide-y divide-slate-200">
      {!groups.length ? <tr><td colSpan="4" className="px-4 py-8 text-center text-gray-500">No Loom Groups found</td></tr> : groups.map((group) => { const selected = assignments[String(group.id)] || []; const isOpen = openGroupId === group.id; return <tr key={group.id} className="align-top hover:bg-slate-50"><td className="px-4 py-4 font-semibold">{group.name}</td><td className="px-4 py-4 text-sm text-gray-600">{(group.looms || []).length} Loom(s)</td><td className="px-4 py-4 text-sm text-gray-600">{selected.length ? selected.map((id) => weavers.find((item) => String(item.id) === id)?.name || id).join(', ') : 'Unassigned'}</td><td className="px-4 py-4"><div className="relative w-64"><button type="button" onClick={() => setOpenGroupId(isOpen ? null : group.id)} disabled={saving} className="flex w-full items-center justify-between rounded-md border border-gray-300 bg-white px-3 py-2 text-left text-sm text-gray-700 shadow-sm disabled:cursor-not-allowed disabled:opacity-60"><span>{selected.length ? `${selected.length} Weaver${selected.length === 1 ? '' : 's'} selected` : 'Assign Weavers'}</span><span className="ml-2 text-gray-400" aria-hidden="true">{isOpen ? '▴' : '▾'}</span></button>{isOpen && <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg">{weavers.length ? weavers.map((weaver) => <label key={weaver.id} className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-blue-50"><input type="checkbox" checked={selected.includes(String(weaver.id))} onChange={() => toggleWeaver(group.id, weaver.id)} disabled={saving} className="h-4 w-4 rounded border-gray-300 text-blue-600" /><span>{weaver.name} ({weaver.employee_id})</span></label>) : <p className="px-3 py-2 text-sm text-gray-500">No weavers available</p>}</div>}</div></td></tr>; })}
    </tbody></table></div>}
    <div className="flex justify-end"><button onClick={handleSave} disabled={saving || loading || !shifts.length} className="px-6 py-2 text-white rounded-md font-medium disabled:opacity-50" style={{ backgroundColor: 'rgb(29, 78, 216)' }}>{saving ? 'Saving...' : 'Save Group Assignments'}</button></div>
  </div>;
}

export default WeaverAssignmentScreen;
