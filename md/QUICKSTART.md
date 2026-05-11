# Quick Start Guide

Get the Storage Dashboard up and running in 5 minutes.

## Step 1: Configure Environment

```bash
# Copy the example env file
cp .env.example .env

# Edit .env and add your AWS credentials
# AWS_ACCESS_KEY_ID=AKIAXXE7CIUOYAMLILOQ
# AWS_SECRET_ACCESS_KEY=your_secret_here
```

## Step 2: Add Firestore Export

Place your Firestore organizations export JSON file in the project root:
```
firestore_organizations_nested_export.json
```

See `firestore_organizations_nested_export.example.json` for the expected format.

## Step 3: Install Dependencies

```bash
npm install
```

## Step 4: Verify AWS Setup

Ensure your AWS account has:
- S3 bucket: `ikarus-delta-hierarchial-assets-storage`
- DynamoDB table: `ikarus-delta-size-registry` (with pk and sk as String)

## Step 5: Run Initial Sync

```bash
npm run sync
```

This will:
1. Load the Firestore hierarchy
2. Scan the entire S3 bucket
3. Calculate storage and costs
4. Write everything to DynamoDB

Progress will print to console. Initial sync may take 10-30 minutes.

## Step 6: Start the API

In a new terminal:
```bash
npm start
```

API runs on `http://localhost:3001`

## Step 7: Add to Your React App

In your React project's main component:

```jsx
import StorageDashboard from './components/storage-dashboard/StorageDashboard';

function App() {
  return (
    <div>
      <StorageDashboard apiBaseUrl="http://localhost:3001" />
    </div>
  );
}

export default App;
```

Copy the entire `src/components/storage-dashboard/` folder to your React project.

Add required dependencies to your `package.json`:
```json
{
  "dependencies": {
    "recharts": "^2.10.3",
    "axios": "^1.6.2"
  }
}
```

## Step 8: Open Dashboard

Navigate to your React app. You should see:
- Two bar charts (Storage and Costs)
- Table with all organizations
- Clickable rows to drill down

## Common Commands

```bash
# Full bucket sync
npm run sync

# Sync one organization
node sync_sizes.js --org org-123

# Sync one directory
node sync_sizes.js --org org-123 --dir dir-456

# Sync one product
node sync_sizes.js --org org-123 --dir dir-456 --product prod-123

# Start API server
npm start
```

## Troubleshooting

**"Cannot find module 'aws-sdk'"**
```bash
npm install aws-sdk
```

**"DynamoDB table not found"**
- Create table `ikarus-delta-size-registry` with pk (String) and sk (String)
- Verify AWS credentials and region

**"Firestore export file not found"**
- Ensure `firestore_organizations_nested_export.json` exists in root
- Check the file path in `.env`

**API returns 500 errors**
- Check `.env` credentials
- Verify DynamoDB table has data (run sync first)
- Check console for detailed error messages

## Next Steps

- Set up automated syncs with cron jobs
- Configure CloudWatch alarms for cost thresholds
- Export reports to CSV
- Integrate with your monitoring dashboard
