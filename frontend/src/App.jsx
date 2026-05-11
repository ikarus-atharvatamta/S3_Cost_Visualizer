import React from 'react';
import StorageDashboard from './components/storage-dashboard/StorageDashboard';
import './App.css';

function App() {
  // Set demoMode={true} to see empty UI without API calls
  // Set demoMode={false} to fetch real data from API
  const DEMO_MODE = false;
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3003';

  return (
    <StorageDashboard
      apiBaseUrl={API_BASE_URL}
      demoMode={DEMO_MODE}
    />
  );
}

export default App;
