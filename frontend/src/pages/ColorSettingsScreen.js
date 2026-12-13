import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function ColorSettingsScreen() {
  const [loading, setLoading] = useState(false);
  const [thresholds, setThresholds] = useState({
    efficiency: {
      green: { min: 95, max: 100 },
      orange: { min: 90, max: 94 },
      red: { min: 0, max: 89 }
    },
    stops: {
      green: { min: 0, max: 14 },
      orange: { min: 15, max: 20 },
      red: { min: 21, max: 999 }
    }
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API_URL}/api/settings`, { withCredentials: true });
      if (response.data.settings?.color_coding) {
        setThresholds(response.data.settings.color_coding);
      }
    } catch (error) {
      console.error('Failed to fetch settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      await axios.put(`${API_URL}/api/settings`, { color_coding: thresholds }, { withCredentials: true });
      alert('Color settings saved successfully!');
    } catch (error) {
      console.error('Failed to save settings:', error);
      alert('Failed to save settings');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold" style={{ color: 'rgb(29, 78, 216)' }}>Color Coding Settings</h3>
        <button
          onClick={handleSave}
          disabled={loading}
          className="px-6 py-2 text-white rounded-md font-medium"
          style={{ backgroundColor: 'rgb(29, 78, 216)' }}
        >
          {loading ? 'Loading...' : 'Save Settings'}
        </button>
      </div>

      {/* Efficiency Thresholds */}
      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <h4 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Efficiency Thresholds (%)</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="border-l-4 border-green-500 pl-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Green (Excellent)</label>
            <div className="flex gap-2">
              <input
                type="number"
                value={thresholds.efficiency.green.min}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  efficiency: {
                    ...thresholds.efficiency,
                    green: { ...thresholds.efficiency.green, min: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Min"
              />
              <input
                type="number"
                value={thresholds.efficiency.green.max}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  efficiency: {
                    ...thresholds.efficiency,
                    green: { ...thresholds.efficiency.green, max: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Max"
              />
            </div>
          </div>

          <div className="border-l-4 border-orange-500 pl-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Orange (Average)</label>
            <div className="flex gap-2">
              <input
                type="number"
                value={thresholds.efficiency.orange.min}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  efficiency: {
                    ...thresholds.efficiency,
                    orange: { ...thresholds.efficiency.orange, min: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Min"
              />
              <input
                type="number"
                value={thresholds.efficiency.orange.max}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  efficiency: {
                    ...thresholds.efficiency,
                    orange: { ...thresholds.efficiency.orange, max: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Max"
              />
            </div>
          </div>

          <div className="border-l-4 border-red-500 pl-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Red (Poor)</label>
            <div className="flex gap-2">
              <input
                type="number"
                value={thresholds.efficiency.red.min}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  efficiency: {
                    ...thresholds.efficiency,
                    red: { ...thresholds.efficiency.red, min: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Min"
              />
              <input
                type="number"
                value={thresholds.efficiency.red.max}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  efficiency: {
                    ...thresholds.efficiency,
                    red: { ...thresholds.efficiency.red, max: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Max"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Stops Thresholds */}
      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <h4 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Stop Count Thresholds (per day)</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="border-l-4 border-green-500 pl-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Green (Good)</label>
            <div className="flex gap-2">
              <input
                type="number"
                value={thresholds.stops.green.min}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  stops: {
                    ...thresholds.stops,
                    green: { ...thresholds.stops.green, min: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Min"
              />
              <input
                type="number"
                value={thresholds.stops.green.max}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  stops: {
                    ...thresholds.stops,
                    green: { ...thresholds.stops.green, max: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Max"
              />
            </div>
          </div>

          <div className="border-l-4 border-orange-500 pl-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Orange (Warning)</label>
            <div className="flex gap-2">
              <input
                type="number"
                value={thresholds.stops.orange.min}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  stops: {
                    ...thresholds.stops,
                    orange: { ...thresholds.stops.orange, min: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Min"
              />
              <input
                type="number"
                value={thresholds.stops.orange.max}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  stops: {
                    ...thresholds.stops,
                    orange: { ...thresholds.stops.orange, max: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Max"
              />
            </div>
          </div>

          <div className="border-l-4 border-red-500 pl-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Red (Critical)</label>
            <div className="flex gap-2">
              <input
                type="number"
                value={thresholds.stops.red.min}
                onChange={(e) => setThresholds({
                  ...thresholds,
                  stops: {
                    ...thresholds.stops,
                    red: { ...thresholds.stops.red, min: parseInt(e.target.value) }
                  }
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder="Min"
              />
              <span className="flex items-center text-gray-500">+</span>
            </div>
          </div>
        </div>
      </div>

      {/* Preview */}
      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <h4 className="text-lg font-bold mb-4" style={{ color: 'rgb(29, 78, 216)' }}>Row Color Preview</h4>
        <div className="space-y-2">
          <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded">
            <p className="font-medium">Excellent Performance</p>
            <p className="text-sm text-gray-600">Efficiency: 95-100% | Stops: 0-14</p>
          </div>
          <div className="bg-yellow-50 border-l-4 border-orange-500 p-4 rounded">
            <p className="font-medium">Average Performance</p>
            <p className="text-sm text-gray-600">Efficiency: 90-94% | Stops: 15-20</p>
          </div>
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded">
            <p className="font-medium">Needs Attention</p>
            <p className="text-sm text-gray-600">Efficiency: 0-89% | Stops: 21+</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ColorSettingsScreen;
