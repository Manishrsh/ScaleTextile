const readModels = require('./simplifiedReadModelService');

async function getLiveLooms() {
  return readModels.getLiveRows();
}

async function getCurrentAirconData() {
  // Aircon/order snapshots are intentionally not part of the simplified
  // architecture. Keep the response shape for existing clients.
  return { aircon: [], avg_humidity: null, source: 'live_data' };
}

async function getCurrentOrders() {
  return [];
}

async function getLiveSnapshot() {
  const [looms, aircon, orders] = await Promise.all([
    getLiveLooms(),
    getCurrentAirconData(),
    getCurrentOrders(),
  ]);
  return { looms, aircon, orders };
}

async function getPerformanceRows({ date, startDate, endDate, shift = 'all', machine = 'all', weaverId, article } = {}) {
  return readModels.getSummaryRows({ date, startDate, endDate, shift, machine, weaverId, article });
}

async function getAirconTrends() {
  return [];
}

module.exports = {
  getLiveLooms,
  getCurrentAirconData,
  getCurrentOrders,
  getLiveSnapshot,
  getPerformanceRows,
  getAirconTrends,
};
