# Ikarus Delta Storage Cost Dashboard

A comprehensive system for monitoring AWS S3 storage costs and usage across organizations, directories, and products.

## System Overview

The system consists of three components:

1. **sync_sizes.js** - Node.js script that scans S3, cross-references Firestore hierarchy, calculates costs, and writes to DynamoDB
2. **query_api.js** - Express backend API that serves data from DynamoDB to the React frontend
3. **React StorageDashboard** - Interactive dashboard for visualizing storage usage and costs

## Setup

### Prerequisites

- Node.js 14+
- AWS account with:
  - S3 bucket: `ikarus-delta-hierarchial-assets-storage`
  - DynamoDB table: `ikarus-delta-size-registry`
  - AWS credentials (Access Key ID and Secret Access Key)
- Firestore export JSON file with organization hierarchy

### Installation

1. Install dependencies:
```bash
npm install
```

2. Create `.env` file (copy from `.env.example`):
```bash
cp .env.example .env
```

3. Update `.env` with your AWS credentials:
```env
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_key_here
AWS_SECRET_ACCESS_KEY=your_secret_here
S3_BUCKET_NAME=ikarus-delta-hierarchial-assets-storage
DYNAMODB_TABLE_NAME=ikarus-delta-size-registry
FIRESTORE_EXPORT_PATH=./firestore_organizations_nested_export.json
```

4. Place your Firestore export JSON file as `firestore_organizations_nested_export.json`

### DynamoDB Table Setup

Create a DynamoDB table with the following schema:

```
Table Name: ikarus-delta-size-registry
Partition Key (pk): String
Sort Key (sk): String
```

## Usages

### Syncing S3 Data

#### Full bucket sync (all organizations):
```bash
npm run sync
# or
node sync_sizes.js
```

#### Sync specific organization:
```bash
node sync_sizes.js --org org-123
```

#### Sync specific directory:
```bash
node sync_sizes.js --org org-123 --dir dir-456
```

#### Sync specific product:
```bash
node sync_sizes.js --org org-123 --dir dir-456 --product prod-123
```

### Running the API

```bash
npm start
# or
npm run api
# or
node query_api.js
```

The API will start on `http://localhost:3001`

### Using the React Dashboard

Import the `StorageDashboard` component into your React app:

```jsx
import StorageDashboard from './components/storage-dashboard/StorageDashboard';

function App() {
  return (
    <StorageDashboard apiBaseUrl="http://localhost:3001" />
  );
}

export default App;
```

## API Endpoints

### GET /api/orgs
Fetch all organizations with aggregated storage and cost data.

**Response:**
```json
[
  {
    "pk": "ORG#org-123",
    "sk": "ORG",
    "level": "ORG",
    "name": "Acme Manufacturing",
    "totalAssets": 1500,
    "assetsSize": 1099511627776,
    "masterJsonSize": 107374182,
    "totalSize": 1099619001958,
    "sizeReadable": "1.00 TB",
    "s3StorageCost": 25.00,
    "s3SyncCost": 0.77,
    "dynamoDbCost": 0.38,
    "totalCost": 26.15,
    "lastSyncedAt": "2025-05-07T10:30:00Z"
  }
]
```

### GET /api/orgs/:orgId/dirs
Fetch all directories under an organization.

**Response:** Array of directory objects with same fields as above

### GET /api/orgs/:orgId/dirs/:dirId/products
Fetch all products under a directory.

**Response:** Array of product objects with same fields as above

### POST /api/sync/org/:orgId
Trigger sync for a specific organization. Returns when sync completes.

### POST /api/sync/dir/:orgId/:dirId
Trigger sync for a specific directory.

### POST /api/sync/product/:orgId/:dirId/:productId
Trigger sync for a specific product.

## DynamoDB Data Structure

### Organization Entry
```
pk: ORG#org-123
sk: ORG
level: ORG
name: "Acme Manufacturing"
... (cost and size fields)
```

### Directory Entry
```
pk: ORG#org-123
sk: DIR#dir-456
level: DIR
name: "Product Development"
... (cost and size fields)
```

### Product Entry
```
pk: ORG#org-123
sk: DIR#dir-456#PRODUCT#prod-123
level: PRODUCT
name: "Widget A"
... (cost and size fields)
```

## Cost Calculation

Costs are calculated using ap-south-1 pricing:

- **S3 Storage:** $0.025 per GB per month
- **S3 Sync:** $0.0007 per GB per month
- **DynamoDB:** $0.00025 per write operation

Total cost = (Assets Size + master.json Size) × (S3 Storage + S3 Sync) + Asset Count × DynamoDB

## React Component Structure

```
src/components/storage-dashboard/
├── StorageDashboard.jsx          # Main component, handles navigation
├── LandingPage.jsx               # Organizations view
├── DirectoryPage.jsx             # Directories view
├── ProductPage.jsx               # Products view
├── Breadcrumb.jsx                # Navigation breadcrumb
├── StorageBarChart.jsx           # Storage usage chart
├── CostBarChart.jsx              # Cost breakdown chart
├── SyncButton.jsx                # Sync trigger button
└── CostBreakdownTooltip.jsx      # Cost tooltip component
```

## Features

### Dashboard Views

1. **Landing Page (Organizations)**
   - Bar chart showing storage usage by organization
   - Bar chart showing total monthly costs by organization
   - Table with detailed metrics and sync buttons
   - Click rows to drill down to directories

2. **Directory View**
   - Same layout as landing page, scoped to selected org
   - Shows all directories in that organization
   - Click rows to drill down to products

3. **Product View**
   - Same layout, scoped to selected directory
   - Shows all products in that directory
   - Detailed product-level metrics

### Breadcrumb Navigation
- Clickable breadcrumb trail at top
- Navigate back to any previous level
- Shows: All Orgs → Org Name → Dir Name

### Sync Controls
- Per-row sync buttons at any level
- Clicking triggers scoped sync via API
- Shows loading spinner during sync
- Auto-refreshes data on completion

### Sorting and Filtering
- Sort storage by ascending/descending
- Sort costs by ascending/descending
- Instant UI update without page reload

## Troubleshooting

### Sync fails with "Firestore export not found"
Ensure `firestore_organizations_nested_export.json` exists in the project root.

### API returns empty results
- Verify DynamoDB table exists and has data
- Check AWS credentials in `.env`
- Verify AWS region matches

### React component not rendering
- Ensure API is running on the configured port
- Check browser console for CORS errors
- Verify API base URL in StorageDashboard props

### High DynamoDB costs
- Consider reducing sync frequency
- Use scoped syncs (--org, --dir, --product) for incremental updates
- Batch syncs to off-peak hours

## Security Notes

- **Never commit `.env` file** - it contains AWS credentials
- Use `.env` for local development only
- For production, use AWS IAM roles or Secrets Manager
- Restrict DynamoDB table access with IAM policies
- Enable S3 bucket versioning and access logging

## Performance Considerations

- Initial full sync may take 10-30 minutes for large buckets
- S3 ListObjectsV2 uses 1 request per 1000 objects (paginated)
- DynamoDB writes batch similar items together
- React charts optimize rendering with recharts

## Future Enhancements

- Export data to CSV/Excel
- Custom date range filtering
- Cost forecasting and trend analysis
- Email alerts for cost thresholds
- Integration with AWS Cost Explorer
- Historical data archival
