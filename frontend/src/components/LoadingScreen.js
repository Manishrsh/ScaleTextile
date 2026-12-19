import React from 'react';

function LoadingScreen({ label = 'Loading...' }) {
  return (
    <div className="app-loading-screen" role="status" aria-live="polite" aria-label={label}>
      <div className="app-loading-spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export default LoadingScreen;
