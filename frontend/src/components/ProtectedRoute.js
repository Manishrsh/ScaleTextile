import React, { useState, useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import axios from 'axios';
import { isRouteAllowed } from '../lib/navigation';
import LoadingScreen from './LoadingScreen';

const API_URL = process.env.REACT_APP_BACKEND_URL || '';

function ProtectedRoute() {
  const [access, setAccess] = useState({ status: 'loading', user: null, menus: [] });
  const location = useLocation();

  useEffect(() => {
    let isCurrent = true;
    const checkAccess = async () => {
      try {
        const userResponse = await axios.get(`${API_URL}/api/auth/me`, { withCredentials: true });
        const navigationResponse = await axios.get(`${API_URL}/api/settings/navigation`, { withCredentials: true });
        if (isCurrent) {
          setAccess({
            status: 'ready',
            user: userResponse.data,
            menus: Array.isArray(navigationResponse.data.menus) ? navigationResponse.data.menus : [],
          });
        }
      } catch (error) {
        if (isCurrent) setAccess({ status: error.response?.status === 401 ? 'unauthenticated' : 'denied', user: null, menus: [] });
      }
    };
    checkAccess();
    return () => { isCurrent = false; };
  }, []);

  if (access.status === 'loading') {
    return <LoadingScreen label="Loading access permissions..." />;
  }

  if (access.status === 'unauthenticated') return <Navigate to="/login" replace state={{ from: location }} />;
  if (access.status !== 'ready' || !isRouteAllowed(access.menus, location.pathname)) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#f3f8fe] p-6">
        <section role="alert" className="max-w-md rounded-lg border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">Access denied</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">Your role does not have permission to open this page.</p>
          <a href="/dashboard" className="mt-4 inline-block text-sm font-medium text-blue-700 underline">Return to dashboard</a>
        </section>
      </main>
    );
  }

  return <Outlet context={{ user: access.user }} />;
}

export default ProtectedRoute;
