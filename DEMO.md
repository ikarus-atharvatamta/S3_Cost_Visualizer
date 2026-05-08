# Demo Mode - View Dashboard UI Only

To see the dashboard UI without any API calls or data fetching, use **demo mode**.

## Quick Start

### In your React app:

```jsx
import StorageDashboard from './components/storage-dashboard/StorageDashboard';

function App() {
  return (
    <StorageDashboard 
      apiBaseUrl="http://localhost:3001"
      demoMode={true}
    />
  );
}

export default App;
```

### What You'll See

- **Storage Bar Chart** - Empty chart with axes and legend
- **Cost Bar Chart** - Empty chart with axes and legend  
- **Organizations Table** - Empty table with all column headers
  - Name
  - Total Assets
  - Assets Size
  - master.json Size
  - Total Size
  - S3 Cost
  - DynamoDB Cost
  - Total Cost
  - Last Synced
  - Actions (Sync button)

### Navigation

In demo mode, tables are empty but:
- Row click handlers still work (for testing navigation)
- Breadcrumb renders correctly
- Sync buttons are clickable (but don't actually sync)
- All UI elements are interactive

## Switching to Real Data

Once your S3 bucket and DynamoDB table are ready:

```jsx
<StorageDashboard 
  apiBaseUrl="http://localhost:3001"
  demoMode={false}  // Switch to real API calls
/>
```

The component will immediately start fetching and rendering real data from your API.

## What's NOT Shown in Demo Mode

- Loading spinners (removed from UI flow)
- Error messages (no API calls to fail)
- Real data in tables/charts
- Actual sync operations

Everything else is fully functional for UI/UX testing.
