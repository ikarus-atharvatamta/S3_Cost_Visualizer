import React from 'react';
import StorageDashboard from './components/storage-dashboard/StorageDashboard';
import './App.css';

function App() {
  // Set demoMode={true} to see empty UI without API calls
  // Set demoMode={false} to fetch real data from API (requires API server running on 3002)
  const DEMO_MODE = false;

  return (
    <StorageDashboard
      apiBaseUrl="http://localhost:3002"
      demoMode={DEMO_MODE}
    />
  );
}

export default App;
