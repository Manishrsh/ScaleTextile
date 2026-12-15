import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function OrdersPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const activePage = location.pathname.replace(/\/+$/, '').endsWith('/beams') ? 'beams' : 'orders';
  const [orders, setOrders] = useState([]);
  const [beams, setBeams] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        if (activePage === 'orders') {
          const response = await axios.get(`${API_URL}/api/orders`, { withCredentials: true });
          setOrders(response.data.orders || []);
        } else if (activePage === 'beams') {
          const response = await axios.get(`${API_URL}/api/orders/beams`, { withCredentials: true });
          setBeams(response.data.beams || []);
        }
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [activePage]);

  return (
    <div className="space-y-6">
      <nav aria-label="Order pages" className="flex flex-wrap gap-3">
        <button
          type="button"
          aria-current={activePage === 'orders' ? 'page' : undefined}
          onClick={() => navigate('/orders')}
          className={`rounded-md px-6 py-2.5 text-sm font-bold shadow-sm transition-colors ${activePage === 'orders' ? 'bg-blue-700 text-white' : 'border border-slate-200 bg-white text-gray-700 hover:bg-slate-50'}`}
        >
          Active Orders
        </button>
        <button
          type="button"
          aria-current={activePage === 'beams' ? 'page' : undefined}
          onClick={() => navigate('/orders/beams')}
          className={`rounded-md px-6 py-2.5 text-sm font-bold shadow-sm transition-colors ${activePage === 'beams' ? 'bg-blue-700 text-white' : 'border border-slate-200 bg-white text-gray-700 hover:bg-slate-50'}`}
        >
          Beam Monitoring
        </button>
      </nav>

      {loading ? (
        <div className="flex justify-center p-12 bg-white rounded-lg border border-slate-200">
          <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent"></div>
        </div>
      ) : activePage === 'orders' ? (
        <OrdersTable orders={orders} />
      ) : (
        <BeamsTable beams={beams} />
      )}
    </div>
  );
}

function OrdersTable({ orders }) {
  if (orders.length === 0) {
    return <div className="bg-white rounded-lg border border-slate-200 p-8 text-center text-gray-500">No orders found in raw_data.</div>;
  }

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="px-4 py-3 font-semibold text-gray-700">Order #</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Machine</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Article</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Target Length</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Produced Length</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Remaining</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Progress</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-mono text-xs">
          {orders.map((order) => {
            const pct = Math.min(100, Math.max(0, parseFloat(order.progress || 0)));
            return (
              <tr key={order._id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-bold text-blue-600">{order.order_number}</td>
                <td className="px-4 py-3 font-bold text-gray-800">L-{order.machine}</td>
                <td className="px-4 py-3 font-sans font-medium text-gray-800">{order.article_name || order.article}</td>
                <td className="px-4 py-3 font-bold">{order.total_length} m</td>
                <td className="px-4 py-3 font-bold text-emerald-600">{order.produced_length} m</td>
                <td className="px-4 py-3 text-gray-600">{order.remaining_length} m</td>
                <td className="px-4 py-3 min-w-[140px]">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-slate-200 rounded-full h-2 overflow-hidden">
                      <div className="h-2 rounded-full bg-blue-600" style={{ width: `${pct}%` }}></div>
                    </div>
                    <span className="text-xs font-bold text-gray-700">{pct}%</span>
                  </div>
                </td>
                <td className="px-4 py-3 font-sans">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    order.status === 'completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                  }`}>{order.status.toUpperCase()}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function BeamsTable({ beams }) {
  if (beams.length === 0) {
    return <div className="bg-white rounded-lg border border-slate-200 p-8 text-center text-gray-500">No beams found.</div>;
  }

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="px-4 py-3 font-semibold text-gray-700">Beam #</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Article</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Set Length</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Used Cloth Length</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Remaining</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Assigned Loom</th>
            <th className="px-4 py-3 font-semibold text-gray-700">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-mono text-xs">
          {beams.map((beam) => (
            <tr key={beam._id} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-bold text-blue-600">{beam.beam_number}</td>
              <td className="px-4 py-3 font-sans font-medium text-gray-800">{beam.article}</td>
              <td className="px-4 py-3 font-bold">{beam.total_length} m</td>
              <td className="px-4 py-3 font-bold text-emerald-600">{beam.used_length} m</td>
              <td className="px-4 py-3 text-gray-600">{beam.remaining_length} m</td>
              <td className="px-4 py-3 font-bold text-blue-800">{beam.assigned_loom || beam.assigned_loom_id?.loom_number || 'N/A'}</td>
              <td className="px-4 py-3 font-sans">
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  beam.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                }`}>{beam.status.toUpperCase()}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default OrdersPage;
