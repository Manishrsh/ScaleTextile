import React, { useState } from 'react';

function GroupConfigScreen() {
  const [groups, setGroups] = useState([
    { id: 1, name: 'Group A', machines: ['L-001', 'L-002', 'L-003'], weaver: 'John Doe' },
    { id: 2, name: 'Group B', machines: ['L-006', 'L-007'], weaver: 'Jane Smith' },
    { id: 3, name: 'Group C', machines: ['L-011'], weaver: 'Bob Wilson' }
  ]);
  const [selectedGroup, setSelectedGroup] = useState(groups[0]);
  const [availableMachines] = useState(['L-004', 'L-005', 'L-008', 'L-009', 'L-010']);

  const addMachineToGroup = (machine) => {
    const updated = groups.map(g => 
      g.id === selectedGroup.id 
        ? { ...g, machines: [...g.machines, machine] }
        : g
    );
    setGroups(updated);
    setSelectedGroup(updated.find(g => g.id === selectedGroup.id));
  };

  const removeMachineFrom Group = (machine) => {
    const updated = groups.map(g => 
      g.id === selectedGroup.id 
        ? { ...g, machines: g.machines.filter(m => m !== machine) }
        : g
    );
    setGroups(updated);
    setSelectedGroup(updated.find(g => g.id === selectedGroup.id));
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Group List */}
        <div className="bg-white rounded-lg border border-slate-200 p-4">
          <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Groups</h3>
          <div className="space-y-2">
            {groups.map(group => (
              <div
                key={group.id}
                onClick={() => setSelectedGroup(group)}
                className={`p-3 rounded-md cursor-pointer border-2 ${
                  selectedGroup.id === group.id 
                    ? 'border-blue-500 bg-blue-50' 
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <p className="font-bold">{group.name}</p>
                <p className="text-xs text-gray-500">{group.machines.length} machines</p>
                <p className="text-xs text-gray-600">Weaver: {group.weaver}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Machine Selector */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-slate-200 p-6">
          <h3 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>
            Configure {selectedGroup.name}
          </h3>

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">Assign Weaver</label>
            <input
              type="text"
              value={selectedGroup.weaver}
              onChange={(e) => {
                const updated = groups.map(g => 
                  g.id === selectedGroup.id ? { ...g, weaver: e.target.value } : g
                );
                setGroups(updated);
                setSelectedGroup(updated.find(g => g.id === selectedGroup.id));
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-md"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="text-sm font-medium text-gray-700 mb-3">Current Machines</h4>
              <div className="space-y-2">
                {selectedGroup.machines.map(machine => (
                  <div key={machine} className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-md">
                    <span className="font-mono font-bold">{machine}</span>
                    <button
                      onClick={() => removeMachineFromGroup(machine)}
                      className="text-red-600 hover:text-red-800 text-sm"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-sm font-medium text-gray-700 mb-3">Available Machines</h4>
              <div className="space-y-2">
                {availableMachines.map(machine => (
                  <div key={machine} className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-md">
                    <span className="font-mono font-bold">{machine}</span>
                    <button
                      onClick={() => addMachineToGroup(machine)}
                      className="text-green-600 hover:text-green-800 text-sm"
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              onClick={() => alert('Configuration saved!')}
              className="px-6 py-2 text-white rounded-md font-medium"
              style={{ backgroundColor: 'rgb(29, 78, 216)' }}
            >
              Save Configuration
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default GroupConfigScreen;
