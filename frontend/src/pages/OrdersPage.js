import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL;

function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [beams, setBeams] = useState([]);
  const [activeTab, setActiveTab] = useState('orders');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        if (activeTab === 'orders') {
          const response = await axios.get(`${API_URL}/api/orders`, { withCredentials: true });
          setOrders(response.data.orders || []);
        } else {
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
  }, [activeTab]);

  return (
    <div>
      <div className="flex gap-4 mb-6">
        <button
          onClick={() => setActiveTab('orders')}
          className={`px-6 py-2 rounded-md font-medium ${activeTab === 'orders' ? 'text-white' : 'bg-white text-gray-700'}`}
          style={activeTab === 'orders' ? { backgroundColor: 'rgb(29, 78, 216)' } : {}}
        >
          Orders
        </button>
        <button
          onClick={() => setActiveTab('beams')}
          className={`px-6 py-2 rounded-md font-medium ${activeTab === 'beams' ? 'text-white' : 'bg-white text-gray-700'}`}
          style={activeTab === 'beams' ? { backgroundColor: 'rgb(29, 78, 216)' } : {}}
        >
          Beams
        </button>
        <button
          onClick={() => setActiveTab('warp')}
          className={`px-6 py-2 rounded-md font-medium ${activeTab === 'warp' ? 'text-white' : 'bg-white text-gray-700'}`}
          style={activeTab === 'warp' ? { backgroundColor: 'rgb(29, 78, 216)' } : {}}
        >
          Warp Tracking
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center p-8"><div className="animate-spin rounded-full h-12 w-12 border-b-2" style={{ borderColor: 'rgb(29, 78, 216)' }}></div></div>
      ) : activeTab === 'orders' ? (
        <OrdersTable orders={orders} />
      ) : activeTab === 'beams' ? (
        <BeamsTable beams={beams} />
      ) : (
        <WarpTracking />
      )}
    </div>
  );
}

function OrdersTable({ orders }) {
  if (orders.length === 0) {
    return <div className="bg-white rounded-lg border p-8 text-center text-gray-500">No orders found. Create sample orders in the database.</div>;
  }

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      <table className="w-full">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Order #</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Customer</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total Length</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Produced</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Remaining</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Progress</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {orders.map((order) => {
            const progress = ((order.produced_length / order.total_length) * 100).toFixed(1);
            return (
              <tr key={order._id} className="hover:bg-slate-50">
                <td className="px-6 py-4 font-mono font-bold">{order.order_number}</td>
                <td className="px-6 py-4">{order.customer_name}</td>
                <td className="px-6 py-4 font-mono">{order.total_length}m</td>
                <td className="px-6 py-4 font-mono">{order.produced_length}m</td>
                <td className="px-6 py-4 font-mono">{order.total_length - order.produced_length}m</td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-gray-200 rounded-full h-2">
                      <div className="h-2 rounded-full" style={{ width: `${progress}%`, backgroundColor: 'rgb(29, 78, 216)' }}></div>
                    </div>
                    <span className="text-sm font-mono">{progress}%</span>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span className={`px-3 py-1 rounded-full text-xs ${
                    order.status === 'completed' ? 'bg-green-100 text-green-800' :
                    order.status === 'in_progress' ? 'bg-blue-100 text-blue-800' :
                    order.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                    'bg-gray-100 text-gray-800'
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
    return <div className="bg-white rounded-lg border p-8 text-center text-gray-500">No beams found. Create sample beams in the database.</div>;
  }

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      <table className="w-full">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Beam #</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total Length</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Used</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Remaining</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assigned Loom</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {beams.map((beam) => (
            <tr key={beam._id} className="hover:bg-slate-50">
              <td className="px-6 py-4 font-mono font-bold">{beam.beam_number}</td>
              <td className="px-6 py-4 font-mono">{beam.total_length}m</td>
              <td className="px-6 py-4 font-mono">{beam.used_length}m</td>
              <td className="px-6 py-4 font-mono">{beam.remaining_length}m</td>
              <td className="px-6 py-4">
                <span className={`px-3 py-1 rounded-full text-xs ${
                  beam.status === 'available' ? 'bg-green-100 text-green-800' :
                  beam.status === 'in_use' ? 'bg-blue-100 text-blue-800' :
                  'bg-gray-100 text-gray-800'
                }`}>{beam.status.toUpperCase()}</span>
              </td>
              <td className="px-6 py-4">{beam.assigned_loom_id?.loom_number || 'N/A'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WarpTracking() {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-8 text-center">
      <p className="text-gray-600">Warp tracking feature - Coming soon</p>
    </div>
  );
}

export default OrdersPage;